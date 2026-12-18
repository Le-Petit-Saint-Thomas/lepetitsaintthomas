// Generates content-hashed responsive AVIF + WebP variants into each Astro
// site's `public/_img/` directory and writes a typed `src/lib/image-manifest.ts`
// with exact natural pixel dimensions so every rendered <img>/<picture> has
// zero CLS and real responsive srcset without needing sharp in Cloudflare workerd.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface ImageVariant {
  readonly src: string;
  readonly width: number;
}

interface ImageEntry {
  readonly avif?: readonly ImageVariant[];
  readonly height: number;
  readonly mimeType: string;
  readonly webp?: readonly ImageVariant[];
  readonly width: number;
}

interface PackageTarget {
  readonly extraPaths: readonly string[];
  readonly heroPaths: ReadonlySet<string>;
  readonly name: string;
  readonly rootDir: string;
}

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

const TARGETS: readonly PackageTarget[] = [
  {
    extraPaths: [
      '/email/logo.png',
      '/logos/logo-blanc.svg',
      '/logos/logo-large-white.svg',
      '/logos/logo-orange.svg',
      '/photos/booking/form-catering.jpg',
      '/photos/booking/form-restaurant.jpg',
      '/photos/restaurant/banner.jpg',
      '/videos/pst-home-poster.jpg',
      '/videos/pst-teaser-poster.jpg',
    ],
    heroPaths: new Set([
      '/photos/booking/form-catering.jpg',
      '/photos/booking/form-restaurant.jpg',
      '/photos/catering/mariage-bougeard-471.jpg',
      '/photos/restaurant/banner.jpg',
      '/photos/restaurant/carousel-veranda.jpg',
      '/photos/restaurant/footer.jpg',
      '/videos/pst-home-poster.jpg',
      '/videos/pst-teaser-poster.jpg',
    ]),
    name: 'lpst-restaurant',
    rootDir: path.join(REPO_ROOT, 'packages/lpst-restaurant'),
  },
  {
    extraPaths: [
      '/logos/logo-ink.png',
      '/logos/logo-ink.svg',
      '/logos/logo-white.svg',
      '/photos/home/banner.jpg',
      '/photos/gallery/optimized/00-HERO-LE CLOS ST THOMAS-v2.webp',
    ],
    heroPaths: new Set([
      '/photos/activities/marais-breton-bourrine.jpg',
      '/photos/activities/noirmoutier.jpg',
      '/photos/activities/plages.jpg',
      '/photos/activities/puy-du-fou.jpg',
      '/photos/gallery/optimized/00-HERO-LE CLOS ST THOMAS-v2.webp',
      '/photos/gallery/optimized/contact-hero-2.webp',
      '/photos/gallery/optimized/galerie.webp',
      '/photos/gallery/optimized/galerie2.webp',
      '/photos/gallery/optimized/galerie9.webp',
      '/photos/gallery/optimized/services-banner-sarah-moinard.webp',
      '/photos/home/banner.jpg',
      '/photos/housing/clos-main.jpg',
      '/photos/housing/patio.jpg',
      '/photos/privatisation/sauna.jpg',
      '/photos/privatisation/shooting-photo.webp',
      '/photos/service/saint-gilles-croix-de-vie.webp',
    ]),
    name: 'lpst-housing',
    rootDir: path.join(REPO_ROOT, 'packages/lpst-housing'),
  },
];

const SOURCE_EXTENSIONS = new Set(['.astro', '.json', '.ts', '.tsx']);
const IMAGE_EXTENSIONS = new Set(['.jpeg', '.jpg', '.png', '.svg', '.webp']);
const RASTER_EXTENSIONS = new Set(['.jpeg', '.jpg', '.png', '.webp']);

interface ImageDimensions {
  readonly height: number;
  readonly width: number;
}

const MIME_BY_EXT = {
  '.avif': 'image/avif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
} as const satisfies Readonly<Record<string, string>>;

const MIME_BY_EXT_MAP = new Map<string, string>(Object.entries(MIME_BY_EXT));

const walkSourceFiles = (dir: string): string[] => {
  const results: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(fullPath));
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }

  return results;
};

const discoverReferencedImages = (target: PackageTarget): string[] => {
  const found = new Set<string>(target.extraPaths);
  const srcDir = path.join(target.rootDir, 'src');

  for (const file of walkSourceFiles(srcDir)) {
    const text = readFileSync(file, 'utf-8');

    for (const match of text.matchAll(
      /['"`](?<path>\/(?:photos|videos|images|logos)\/[^'"`\n]+?)['"`]/gu
    )) {
      const candidate = match.groups?.['path'];

      if (
        candidate === undefined ||
        candidate.includes('*') ||
        candidate.includes('$')
      ) {
        continue;
      }

      const ext = path.extname(candidate).toLowerCase();

      if (IMAGE_EXTENSIONS.has(ext)) {
        const diskPath = path.join(target.rootDir, 'public', candidate);

        if (existsSync(diskPath)) {
          found.add(candidate);
        }
      }
    }
  }

  return [...found].toSorted();
};

const parseSvgDimensions = (filePath: string): ImageDimensions => {
  const svg = readFileSync(filePath, 'utf-8');
  const viewBox =
    /viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+(?<w>[\d.]+)[\s,]+(?<h>[\d.]+)\s*["']/iu.exec(
      svg
    );

  if (viewBox?.groups?.['w'] && viewBox.groups['h']) {
    const w = Math.round(Number(viewBox.groups['w']));
    const h = Math.round(Number(viewBox.groups['h']));

    if (w > 0 && h > 0) {
      return { height: h, width: w };
    }
  }

  const widthAttr = /\bwidth=["'](?<w>[\d.]+)(?:px)?["']/iu.exec(svg);
  const heightAttr = /\bheight=["'](?<h>[\d.]+)(?:px)?["']/iu.exec(svg);

  if (widthAttr?.groups?.['w'] && heightAttr?.groups?.['h']) {
    const w = Math.round(Number(widthAttr.groups['w']));
    const h = Math.round(Number(heightAttr.groups['h']));

    if (w > 0 && h > 0) {
      return { height: h, width: w };
    }
  }

  return { height: 100, width: 100 };
};

const probeRasterDimensions = (filePath: string): ImageDimensions => {
  const probe = spawnSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height',
      '-of',
      'csv=p=0:s=x',
      filePath,
    ],
    { encoding: 'utf-8' }
  );

  if (probe.status === 0) {
    const [wRaw, hRaw] = probe.stdout.trim().split('x');
    const width = Number(wRaw);
    const height = Number(hRaw);

    if (
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      return { height, width };
    }
  }

  const sips = spawnSync(
    'sips',
    ['-g', 'pixelWidth', '-g', 'pixelHeight', filePath],
    { encoding: 'utf-8' }
  );

  if (sips.status === 0) {
    const wMatch = /pixelWidth:\s*(?<w>\d+)/u.exec(sips.stdout);
    const hMatch = /pixelHeight:\s*(?<h>\d+)/u.exec(sips.stdout);

    if (wMatch?.groups?.['w'] && hMatch?.groups?.['h']) {
      return {
        height: Number(hMatch.groups['h']),
        width: Number(wMatch.groups['w']),
      };
    }
  }

  throw new Error(`Could not determine dimensions for ${filePath}`);
};

const hasTransparentPixels = (filePath: string): boolean => {
  const ext = path.extname(filePath).toLowerCase();

  if (ext !== '.png' && ext !== '.webp') {
    return false;
  }

  const probe = spawnSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=pix_fmt',
      '-of',
      'csv=p=0',
      filePath,
    ],
    { encoding: 'utf-8' }
  );
  const pixFmt = probe.stdout.trim();

  if (!/(?:rgba|yuva|pal8|ya8|bgra|argb|abgr)/iu.test(pixFmt)) {
    return false;
  }

  const decoded = spawnSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    filePath,
    '-frames:v',
    '1',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-',
  ]);

  if (decoded.status !== 0 || !Buffer.isBuffer(decoded.stdout)) {
    return true;
  }

  const buf = decoded.stdout;

  for (let i = 3; i < buf.length; i += 4) {
    if ((buf[i] ?? 255) < 255) {
      return true;
    }
  }

  return false;
};

const sanitizeSlug = (publicPath: string): string =>
  publicPath
    .replace(/^\/+/u, '')
    .replace(/\.[^.]+$/u, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, '-')
    .replaceAll(/^-+|-+$/gu, '')
    .slice(0, 48);

const computeHash8 = (filePath: string): string =>
  createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 8);

const runExec = async (
  cmd: readonly string[]
): Promise<{ readonly exitCode: number; readonly stdout: string }> => {
  const proc = Bun.spawn([...cmd], {
    stderr: 'ignore',
    stdout: 'pipe',
  });
  const [exitCode, stdout] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
  ]);

  return { exitCode, stdout };
};

const encodeAvif = async (
  inputPath: string,
  outputPath: string,
  targetWidth: number
): Promise<boolean> => {
  if (existsSync(outputPath) && statSync(outputPath).size > 0) {
    return true;
  }

  const result = await runExec([
    'ffmpeg',
    '-y',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-vf',
    `scale=${targetWidth}:-2:flags=lanczos`,
    '-frames:v',
    '1',
    '-pix_fmt',
    'yuv420p',
    '-c:v',
    'libsvtav1',
    '-crf',
    '44',
    '-preset',
    '8',
    '-f',
    'avif',
    outputPath,
  ]);

  if (result.exitCode !== 0 || !existsSync(outputPath)) {
    if (existsSync(outputPath)) {
      unlinkSync(outputPath);
    }

    return false;
  }

  return statSync(outputPath).size > 0;
};

const encodeWebp = async (
  inputPath: string,
  outputPath: string,
  targetWidth: number,
  tmpDir: string
): Promise<boolean> => {
  if (existsSync(outputPath) && statSync(outputPath).size > 0) {
    return true;
  }

  const ext = path.extname(inputPath).toLowerCase();
  let cwebpInput = inputPath;
  let tempPng: string | undefined;

  if (ext === '.webp') {
    tempPng = path.join(
      tmpDir,
      `${path.basename(outputPath, '.webp')}-${process.pid}.png`
    );
    const decoded = await runExec([
      'ffmpeg',
      '-y',
      '-loglevel',
      'error',
      '-i',
      inputPath,
      '-vf',
      `scale=${targetWidth}:-2:flags=lanczos`,
      '-frames:v',
      '1',
      tempPng,
    ]);

    if (decoded.exitCode !== 0 || !existsSync(tempPng)) {
      return false;
    }

    cwebpInput = tempPng;
  }

  const cwebpArgs =
    tempPng === undefined
      ? [
          'cwebp',
          '-quiet',
          '-q',
          '74',
          '-m',
          '4',
          '-resize',
          String(targetWidth),
          '0',
          cwebpInput,
          '-o',
          outputPath,
        ]
      : [
          'cwebp',
          '-quiet',
          '-q',
          '74',
          '-m',
          '4',
          cwebpInput,
          '-o',
          outputPath,
        ];

  const result = await runExec(cwebpArgs);

  if (tempPng !== undefined && existsSync(tempPng)) {
    unlinkSync(tempPng);
  }

  if (result.exitCode !== 0 || !existsSync(outputPath)) {
    if (existsSync(outputPath)) {
      unlinkSync(outputPath);
    }

    return false;
  }

  return statSync(outputPath).size > 0;
};

const computeWidths = (
  naturalWidth: number,
  requested: readonly number[]
): number[] => {
  const widths = new Set<number>();

  for (const w of requested) {
    if (w < naturalWidth) {
      widths.add(w);
    }
  }

  const maxCap = requested.at(-1) ?? 1280;
  widths.add(Math.min(naturalWidth, maxCap));

  return [...widths].toSorted((a, b) => a - b);
};

const processImage = async (
  target: PackageTarget,
  publicPath: string,
  optDir: string,
  tmpDir: string
): Promise<ImageEntry> => {
  const fullPath = path.join(target.rootDir, 'public', publicPath);
  const ext = path.extname(publicPath).toLowerCase();
  const mimeType = MIME_BY_EXT_MAP.get(ext) ?? 'application/octet-stream';

  if (!RASTER_EXTENSIONS.has(ext)) {
    const dims = parseSvgDimensions(fullPath);

    return {
      height: dims.height,
      mimeType,
      width: dims.width,
    };
  }

  const dims = probeRasterDimensions(fullPath);

  // Skip generating srcset variants for tiny icons/logos (< 320px wide), email assets, or brand raster logos.
  if (
    dims.width < 320 ||
    publicPath.startsWith('/email/') ||
    publicPath.startsWith('/logos/')
  ) {
    return {
      height: dims.height,
      mimeType,
      width: dims.width,
    };
  }

  const transparent = hasTransparentPixels(fullPath);
  const isHero = target.heroPaths.has(publicPath);
  const requestedWidths = isHero ? [640, 1280, 1600] : [480, 960];
  const widths = computeWidths(dims.width, requestedWidths);
  const origSize = statSync(fullPath).size;

  const hash8 = computeHash8(fullPath);
  const slug = sanitizeSlug(publicPath);

  const avifVariants: ImageVariant[] = [];
  const webpVariants: ImageVariant[] = [];

  const perWidthResults = await Promise.all(
    widths.map(async (w) => {
      const avifName = `${slug}-${hash8}-${w}.avif`;
      const avifDisk = path.join(optDir, avifName);
      // ffmpeg's single-stream `yuv420p` AVIF drops alpha channels; skip AVIF
      // for images with transparent pixels so browsers use alpha-preserving WebP/PNG.
      const avifPromise = transparent
        ? Promise.resolve(undefined)
        : encodeAvif(fullPath, avifDisk, w).then((ok) =>
            ok ? ({ src: `/_img/${avifName}`, width: w } as const) : undefined
          );

      let webpPromise: Promise<ImageVariant | null>;

      if (ext === '.webp' && w >= dims.width) {
        webpPromise = Promise.resolve({
          src: publicPath.replaceAll(' ', '%20'),
          width: dims.width,
        });
      } else {
        const webpName = `${slug}-${hash8}-${w}.webp`;
        const webpDisk = path.join(optDir, webpName);

        webpPromise = encodeWebp(fullPath, webpDisk, w, tmpDir).then((ok) => {
          if (!ok) {
            return null;
          }

          if (ext === '.webp' && statSync(webpDisk).size >= origSize) {
            unlinkSync(webpDisk);

            return {
              src: publicPath.replaceAll(' ', '%20'),
              width: dims.width,
            };
          }

          return { src: `/_img/${webpName}`, width: w };
        });
      }

      const [avif, webp] = await Promise.all([avifPromise, webpPromise]);

      return { avif, webp };
    })
  );

  for (const result of perWidthResults) {
    if (result.avif) {
      avifVariants.push(result.avif);
    }

    if (result.webp) {
      webpVariants.push(result.webp);
    }
  }

  // Deduplicate webpVariants by width in case original was reused twice.
  const dedupWebp = webpVariants.filter(
    (variant, idx, arr) =>
      arr.findIndex((item) => item.width === variant.width) === idx
  );

  interface MutableImageEntry {
    avif?: readonly ImageVariant[];
    height: number;
    mimeType: string;
    webp?: readonly ImageVariant[];
    width: number;
  }

  const entry: MutableImageEntry = {
    height: dims.height,
    mimeType,
    width: dims.width,
  };

  if (avifVariants.length > 0) {
    entry.avif = avifVariants;
  }

  if (dedupWebp.length > 0) {
    entry.webp = dedupWebp;
  }

  return entry;
};

const runPool = async <T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> => {
  const results = Array.from<R>({ length: items.length });
  let cursor = 0;

  const runNext = async (): Promise<void> => {
    const index = cursor;
    cursor += 1;
    const item = items[index];

    if (item === undefined) {
      return;
    }

    results[index] = await worker(item);

    return runNext();
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, runNext)
  );

  return results;
};

const renderManifestModule = (
  entries: Readonly<Record<string, ImageEntry>>
): string => {
  const lines = [
    '// Auto-generated by scripts/optimize-images.ts — exact image dimensions and',
    '// pre-generated responsive AVIF + WebP srcset variants for zero CLS on Cloudflare Workers.',
    'export interface ImageVariant {',
    '  readonly src: string;',
    '  readonly width: number;',
    '}',
    '',
    'export interface ImageManifestEntry {',
    '  readonly avif?: readonly ImageVariant[];',
    '  readonly height: number;',
    '  readonly mimeType: string;',
    '  readonly webp?: readonly ImageVariant[];',
    '  readonly width: number;',
    '}',
    '',
    `export const IMAGE_MANIFEST = ${JSON.stringify(entries, null, 2)} as const satisfies Readonly<Record<string, ImageManifestEntry>>;`,
    '',
    'const IMAGE_META_BY_PATH = new Map<string, ImageManifestEntry>(',
    '  Object.entries(IMAGE_MANIFEST)',
    ');',
    '',
    'export const getImageMeta = (src: string): ImageManifestEntry | undefined =>',
    '  IMAGE_META_BY_PATH.get(src);',
    '',
    'export const formatSrcSet = (variants: readonly ImageVariant[]): string =>',
    `  variants.map((variant) => \`\${variant.src} \${String(variant.width)}w\`).join(', ');`,
    '',
  ];

  return lines.join('\n');
};

const main = async (): Promise<void> => {
  const tmpDir = path.join(os.tmpdir(), `lpst-img-opt-${process.pid}`);
  mkdirSync(tmpDir, { recursive: true });
  const concurrency = Math.max(2, Math.min(8, os.cpus().length));

  await Promise.all(
    TARGETS.map(async (target) => {
      const start = performance.now();
      const images = discoverReferencedImages(target);
      const optDir = path.join(target.rootDir, 'public/_img');
      mkdirSync(optDir, { recursive: true });

      const processed = await runPool(
        images,
        concurrency,
        async (publicPath) => ({
          entry: await processImage(target, publicPath, optDir, tmpDir),
          publicPath,
        })
      );

      const manifest: Record<string, ImageEntry> = {};
      const referencedOptFiles = new Set<string>();

      for (const item of processed) {
        manifest[item.publicPath] = item.entry;

        for (const variant of [
          ...(item.entry.avif ?? []),
          ...(item.entry.webp ?? []),
        ]) {
          if (variant.src.startsWith('/_img/')) {
            referencedOptFiles.add(variant.src.slice('/_img/'.length));
          }
        }
      }

      for (const existing of readdirSync(optDir)) {
        if (!referencedOptFiles.has(existing)) {
          unlinkSync(path.join(optDir, existing));
        }
      }

      const manifestPath = path.join(
        target.rootDir,
        'src/lib/image-manifest.ts'
      );
      writeFileSync(manifestPath, renderManifestModule(manifest));

      const elapsed = ((performance.now() - start) / 1000).toFixed(1);
      process.stdout.write(
        `[${target.name}] indexed ${images.length} images in ${elapsed}s -> ${path.relative(REPO_ROOT, manifestPath)}\n`
      );
    })
  );

  rmSync(tmpDir, { force: true, recursive: true });
};

await main();
