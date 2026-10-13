export const PDF_WORKER_SOURCE = String.raw`
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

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
const MAX_LAYOUT_ITEMS_PER_PAGE = 2_000;
const MAX_LAYOUT_ITEMS_PER_DOCUMENT = 10_000;
const MAX_LAYOUT_BYTES = 2 * 1024 * 1024;
let original;
let bytes;

async function render(pdf, number, jpeg = false, useDetail = true) {
  const page = await pdf.getPage(number);
  // Small legal identifiers need more detail in financial/party PNG views.
  // Screening keeps its existing JPEG size; both retain the original limits.
  const detailed = jpeg || !useDetail ? null : page.getViewport({ scale: 2.5 });
  // Retain accepted large/UserUnit pages at the previous whole-page scale.
  const scale = detailed && detailed.width * detailed.height <= MAX_PIXELS ? 2.5 : 1.5;
  const viewport = page.getViewport({ scale });
  if (viewport.width * viewport.height > MAX_PIXELS) throw { code: "limit", message: "PDF page exceeds pixel limit" };
  const png = await renderPageAsImage(pdf, number, {
    canvasImport: () => Promise.resolve(canvasModule), scale,
  });
  if (jpeg) {
    const canvas = canvasModule.createCanvas ? canvasModule : canvasModule.default;
    const image = await canvas.loadImage(Buffer.from(png));
    const target = canvas.createCanvas(image.width, image.height);
    const context = target.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, image.width, image.height);
    context.drawImage(image, 0, 0);
    const encoded = target.encodeSync("jpeg", 80);
    if (encoded.byteLength > MAX_IMAGE_BYTES) throw { code: "limit", message: "Rendered page exceeds image limit" };
    return { image: "data:image/jpeg;base64," + encoded.toString("base64"), scale };
  }
  // One bounded whole-page fallback retains previously accepted noisy scans.
  if (png.byteLength > MAX_IMAGE_BYTES && scale > 1.5) return render(pdf, number, false, false);
  if (png.byteLength > MAX_IMAGE_BYTES) throw { code: "limit", message: "Rendered page exceeds image limit" };
  return { image: "data:image/png;base64," + Buffer.from(png).toString("base64"), scale };
}

const imageBytes = (image) => Math.floor(image.length * 0.75);

function layoutText(items) {
    const rows = [];
    for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
        if (!item.str.trim())
            continue;
        const row = rows.find((candidate) => Math.abs(candidate[0].y - item.y) <= Math.max(2, item.height * 0.3));
        if (row)
            row.push(item);
        else
            rows.push([item]);
    }
    let table;
    const label = (value) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\s.]/g, "");
    const scalar = /^[+-]?\d+(?:[.,]\d{1,6})?$/;
    const percent = /^[+-]?\d+(?:[.,]\d{1,6})?\s*%?$/;
    const center = (cell) => (cell.left + cell.right) / 2;
    return rows.map((row, rowIndex) => {
        row.sort((a, b) => a.x - b.x);
        const geometry = row.every((item, index) => [item.x, item.y, item.width, item.height].every(Number.isFinite)
            && item.width > 0 && item.height > 0 && !item.str.includes("|")
            && (index === 0 || item.x >= row[index - 1].x + row[index - 1].width - 0.1));
        const cells = [];
        let end = 0;
        let text = "";
        for (const item of row) {
            const gap = item.x - end;
            const separate = text.length > 0 && gap > Math.max(12, item.height * 1.3);
            const spacing = text && gap > 2 ? " " : "";
            if (text)
                text += separate ? " | " : spacing;
            text += item.str;
            if (!cells.length || separate)
                cells.push({ str: item.str, left: item.x, right: item.x + item.width, height: item.height });
            else {
                const cell = cells[cells.length - 1];
                cell.str += spacing + item.str;
                cell.right = Math.max(cell.right, item.x + item.width);
                cell.height = Math.max(cell.height, item.height);
            }
            end = Math.max(end, item.x + item.width);
        }
        const baseline = row[0].y, height = row.reduce((maximum, item) => Math.max(maximum, item.height), 0);
        const headings = cells.map(cell => label(cell.str));
        const knownHeader = geometry && (cells.length === 6 || cells.length === 7)
            && headings[0] === "code" && headings[1] === "description" && /^(?:qte|quantite)$/.test(headings[2])
            && headings[3] === "puht" && headings[4] === "montantht" && headings[5] === "tva"
            && (cells.length === 6 || /^(?:%rem|rem%|%remise|remise%)$/.test(headings[6]));
        if (knownHeader) {
            table = { cells, baseline, height, row: rowIndex, lastBaseline: baseline };
            return text;
        }
        // Never carry a header across a paragraph, a large gap or an unbounded table.
        if (!table || !geometry || rowIndex - table.row > 64 || table.baseline - baseline > table.height * 48
            || table.lastBaseline - baseline > Math.max(table.height, height) * 4) {
            table = undefined;
            return text;
        }
        const active = table;
        const margin = Math.max(1, active.height * 0.2);
        const nearest = (cell, expected, numeric = false) => {
            const distance = Math.abs(center(cell) - center(active.cells[expected]));
            const spacing = Math.min(...active.cells.filter((_, index) => index !== expected)
                .map(heading => Math.abs(center(heading) - center(active.cells[expected]))));
            // Centred headers and right-aligned values can differ by several glyphs.
            // Keep the value strictly inside its independently printed heading's band.
            return (!numeric || distance <= spacing * 0.45)
                && active.cells.every((heading, index) => index === expected || Math.abs(center(cell) - center(heading)) > distance + margin);
        };
        const start = [0, 1].find(offset => {
            const description = cells[1 - offset], quantity = cells[2 - offset];
            return cells.length + offset >= 5
                && (cells.length + offset === active.cells.length || cells.length + offset === active.cells.length - 1)
                && (offset === 1 || nearest(cells[0], 0) && /^[\p{L}\p{N}][\p{L}\p{N}._/-]{0,39}$/u.test(cells[0].str.trim()))
                && !!description && !!quantity && !scalar.test(description.str.trim())
                // Description length cannot assign a column: bound it by code and its own quantity.
                && description.left > active.cells[0].right + margin && description.right < quantity.left - margin
                && cells.every((cell, index) => index + offset < 2
                    || nearest(cell, index + offset, true) && (index + offset >= 5 ? percent : scalar).test(cell.str.trim()));
        });
        if (start !== undefined) {
            const description = cells[1 - start], quantity = cells[2 - start];
            active.descriptionLeft = description.left;
            active.quantityLeft = quantity.left;
            // Exactly one absent final tax/discount cell. Never insert an interior cell,
            // fill a missing code, invent zero, or use a rate to establish quantity.
            if (start === 0 && cells.length === active.cells.length - 1
                && cells[cells.length - 1].right < active.cells[active.cells.length - 1].left - margin)
                text += " | ";
        }
        else {
            const continuation = cells.length <= 2 && active.descriptionLeft !== undefined && active.quantityLeft !== undefined
                && cells.every(cell => !percent.test(cell.str.trim()) && cell.left >= active.descriptionLeft - margin
                    && cell.right < active.quantityLeft - margin);
            if (!continuation)
                table = undefined;
        }
        if (table)
            table.lastBaseline = baseline;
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
    // PDF.js also loads its CCITT/JBIG2 scan decoder from the bundled wasm directory.
    wasmUrl: fileURLToPath(new URL("../../wasm/", pathToFileURL(pdfjsPath))),
  });
  try {
    if (pdf.numPages < 1 || pdf.numPages > MAX_PAGES) throw { code: "limit", message: "PDF exceeds page limit" };
    const pageNumber = Number(pageArgument);
    if (mode === "render" || mode === "render-jpeg") {
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages)
        throw { code: "corrupt_pdf", message: "Invalid page number" };
      process.stdout.write(JSON.stringify({ image: (await render(pdf, pageNumber, mode === "render-jpeg")).image }));
    } else {
      const pages = [];
      let totalImages = 0;
      let useDetail = true;
      const detailedPages = new Set();
      let totalText = 0;
      let layoutItems = 0;
      let layoutBytes = 0;
      const sourceHash = createHash("sha256").update(original).digest("hex");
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
        let rendered = text.trim().length < 60 || hasRaster ? await render(pdf, number, false, useDetail) : null;
        if (rendered) {
          totalImages += imageBytes(rendered.image);
          if (totalImages > MAX_TOTAL_IMAGE_BYTES && useDetail) {
            // Keep all pages at the original scale if their aggregate needs it.
            // Actual scale tracking avoids a second retry of byte/pixel fallbacks.
            useDetail = false;
            for (const previous of pages) if (detailedPages.has(previous.page))
              previous.image = (await render(pdf, previous.page, false, false)).image;
            detailedPages.clear();
            if (rendered.scale > 1.5) rendered = await render(pdf, number, false, false);
            totalImages = pages.reduce((sum, previous) => sum + (previous.image ? imageBytes(previous.image) : 0), 0)
              + imageBytes(rendered.image);
          }
          if (totalImages > MAX_TOTAL_IMAGE_BYTES) throw { code: "limit", message: "Rendered PDF exceeds image limit" };
          if (rendered.scale > 1.5) detailedPages.add(number);
        }
        let nativeLayout;
        if (text.trim() && content.items.length <= MAX_LAYOUT_ITEMS_PER_PAGE) {
          const rawItems = content.items.flatMap((item, index) => "str" in item ? [{
            id: sourceHash + ":" + number + ":" + index, index, str: item.str, transform: item.transform,
            width: item.width, height: item.height, dir: item.dir, hasEOL: item.hasEOL, fontName: item.fontName,
          }] : []);
          const fontNames = [...new Set(rawItems.map(item => item.fontName))].sort();
          const fonts = fontNames.map(name => ({ name, ascent: content.styles[name]?.ascent,
            descent: content.styles[name]?.descent, vertical: content.styles[name]?.vertical }));
          const viewport = page.getViewport({ scale: 1 });
          const valid = rawItems.length === content.items.length && rawItems.length > 0
            && rawItems.every(item => typeof item.str === "string" && usableNativeText(item.str)
              && typeof item.fontName === "string" && item.fontName.length > 0 && item.fontName.length <= 200
              && item.transform.length === 6 && item.transform.every(Number.isFinite)
              && Number.isFinite(item.width) && item.width >= 0 && Number.isFinite(item.height) && item.height >= 0
              && ["ltr", "rtl", "ttb"].includes(item.dir) && typeof item.hasEOL === "boolean")
            && fonts.length <= 256 && fonts.every(font => Number.isFinite(font.ascent) && Number.isFinite(font.descent)
              && typeof font.vertical === "boolean")
            && page.view.length === 4 && page.view.every(Number.isFinite)
            && page.view[2] > page.view[0] && page.view[3] > page.view[1] && Number.isFinite(page.rotate)
            && Number.isFinite(viewport.width) && viewport.width > 0 && Number.isFinite(viewport.height) && viewport.height > 0
            && viewport.transform.length === 6 && viewport.transform.every(Number.isFinite);
          if (valid && layoutItems + rawItems.length <= MAX_LAYOUT_ITEMS_PER_DOCUMENT) {
            const candidate = { version: 1, sourceHash, page: number, viewBox: page.view, rotation: page.rotate,
              viewport: { width: viewport.width, height: viewport.height, transform: viewport.transform }, hasRaster,
              fonts, items: rawItems };
            const size = Buffer.byteLength(JSON.stringify(candidate));
            if (layoutBytes + size <= MAX_LAYOUT_BYTES) { nativeLayout = candidate; layoutBytes += size; layoutItems += rawItems.length; }
          }
        }
        pages.push({ page: number, text, image: rendered?.image ?? null, ...(nativeLayout ? { nativeLayout } : {}) });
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
