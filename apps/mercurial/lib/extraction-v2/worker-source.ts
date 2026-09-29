export const PDF_WORKER_SOURCE = String.raw`
import { fileURLToPath, pathToFileURL } from "node:url";

// This subprocess owns the official PDF.js and native canvas instances. The
// application's older unpdf reader can use its bundled worker independently.
const [mode, pageArgument, unpdfPath, pdfjsPath, canvasPath] = process.argv.slice(1);
let getDocumentProxy;
let renderPageAsImage;
let imageOperations;
let canvasModule;
let bootstrapStage = "worker_bootstrap";

const MAX_PAGES = 16;
const MAX_PIXELS = 10_000_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_ITEMS = 100_000;
let original;
let bytes;

async function render(pdf, number) {
  const page = await pdf.getPage(number);
  const viewport = page.getViewport({ scale: 1.5 });
  if (viewport.width * viewport.height > MAX_PIXELS) throw { code: "limit", message: "PDF page exceeds pixel limit" };
  const png = await renderPageAsImage(pdf, number, {
    canvasImport: () => Promise.resolve(canvasModule), scale: 1.5,
  });
  if (png.byteLength > MAX_IMAGE_BYTES) throw { code: "limit", message: "Rendered page exceeds image limit" };
  return "data:image/png;base64," + Buffer.from(png).toString("base64");
}

function layoutText(items) {
  const rows = [];
  for (const item of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (!item.str.trim()) continue;
    const row = rows.find((candidate) => Math.abs(candidate[0].y - item.y) <= Math.max(2, item.height * 0.3));
    if (row) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let end = 0;
    let text = "";
    for (const item of row) {
      const gap = item.x - end;
      if (text) text += gap > Math.max(12, item.height * 1.3) ? " | " : gap > 2 ? " " : "";
      text += item.str;
      end = Math.max(end, item.x + item.width);
    }
    return text;
  }).join("\n");
}

function usableNativeText(text) {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code === 0) return false;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(++index);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

try {
  if (![unpdfPath, pdfjsPath, canvasPath].every((value) => typeof value === "string" && value.startsWith("/")))
    throw { code: "infrastructure" };
  bootstrapStage = "import_unpdf";
  const unpdf = await import(pathToFileURL(unpdfPath).href);
  getDocumentProxy = unpdf.getDocumentProxy;
  renderPageAsImage = unpdf.renderPageAsImage;
  bootstrapStage = "import_canvas";
  canvasModule = await import(pathToFileURL(canvasPath).href);
  const canvas = canvasModule.Path2D ? canvasModule : canvasModule.default;
  if (!canvas?.Path2D || !canvas?.DOMMatrix) throw { code: "infrastructure" };
  // PDF.js may resolve a different @napi-rs/canvas version from its own
  // dependency tree. Set constructors from the renderer's canvas first so
  // vector paths and contexts share the same native class.
  globalThis.Path2D = canvas.Path2D;
  globalThis.DOMMatrix = canvas.DOMMatrix;
  bootstrapStage = "import_pdfjs";
  const officialPdfjs = await import(pathToFileURL(pdfjsPath).href);
  bootstrapStage = "setup_pdfjs";
  await unpdf.definePDFJSModule(() => Promise.resolve(officialPdfjs));
  imageOperations = new Set([
    officialPdfjs.OPS.paintImageXObject,
    officialPdfjs.OPS.paintInlineImageXObject,
    officialPdfjs.OPS.paintImageMaskXObject,
    officialPdfjs.OPS.paintJpegXObject,
  ].filter((value) => typeof value === "number"));
  bootstrapStage = "worker_bootstrap";
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  original = Buffer.concat(chunks);
  bytes = Uint8Array.from(original);
  // Serverless hosts may have no system fonts. Use the bundled PDF standard
  // fonts and retain this configured document when rendering its pages.
  // The resolved unpdf CommonJS entry cannot resolve import.meta font defaults.
  // PDF.js' Node data factory reads filesystem paths, not file: URL strings.
  const pdf = await getDocumentProxy(bytes, {
    useSystemFonts: false,
    disableFontFace: true,
    standardFontDataUrl: fileURLToPath(new URL("../../standard_fonts/", pathToFileURL(pdfjsPath))),
    cMapUrl: fileURLToPath(new URL("../../cmaps/", pathToFileURL(pdfjsPath))),
    cMapPacked: true,
  });
  try {
    if (pdf.numPages < 1 || pdf.numPages > MAX_PAGES) throw { code: "limit", message: "PDF exceeds page limit" };
    const pageNumber = Number(pageArgument);
    if (mode === "render") {
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages)
        throw { code: "corrupt_pdf", message: "Invalid page number" };
      process.stdout.write(JSON.stringify({ image: await render(pdf, pageNumber) }));
    } else {
      const pages = [];
      let totalImages = 0;
      let totalText = 0;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const content = await page.getTextContent();
        if (content.items.length > MAX_TEXT_ITEMS) throw { code: "limit", message: "PDF exceeds text item limit" };
        const nativeText = layoutText(content.items.filter((item) => "str" in item).map((item) => ({
          str: item.str, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0, width: item.width, height: item.height,
        })));
        totalText += nativeText.length;
        if (totalText > 120_000) throw { code: "limit", message: "PDF text exceeds limit" };
        // Invalid PDF Unicode is not provenance. Keep the original PDF and
        // render this whole page; never invent clean text by deleting code units.
        const text = usableNativeText(nativeText) ? nativeText : "";
        const operators = await page.getOperatorList();
        const hasRaster = operators.fnArray.some((operation) => imageOperations.has(operation));
        const image = text.trim().length < 60 || hasRaster ? await render(pdf, number) : null;
        if (image) {
          totalImages += Math.floor(image.length * 0.75);
          if (totalImages > MAX_TOTAL_IMAGE_BYTES) throw { code: "limit", message: "Rendered PDF exceeds image limit" };
        }
        pages.push({ page: number, text, image });
      }
      process.stdout.write(JSON.stringify({ pages }));
    }
  } finally { await pdf.loadingTask.destroy(); }
} catch (error) {
  const name = error instanceof Error ? error.name : "";
  const code = error?.code === "limit" ? "limit" : error?.code === "infrastructure" || /module|resolve|package|import|worker version/i.test(String(error?.message ?? "")) ? "infrastructure" : /password|encrypted/i.test(name) ? "encrypted_pdf" : "corrupt_pdf";
  process.stdout.write(JSON.stringify({ error: { code, stage: bootstrapStage, message: code === "limit" ? "PDF exceeds limit" : code === "infrastructure" ? "PDF worker dependencies unavailable" : "PDF cannot be read or rendered" } }));
  process.exitCode = 1;
}

`;
