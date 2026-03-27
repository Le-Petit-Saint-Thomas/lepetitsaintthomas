import sharp from 'sharp';
import { readdir, mkdir } from 'fs/promises';
import { join, parse } from 'path';

const GALLERY_DIR = 'public/photos/gallery';
const OPTIMIZED_DIR = 'public/photos/gallery/optimized';
const THUMB_DIR = 'public/photos/gallery/thumbs';

const LIGHTBOX_WIDTH = 1920;
const LIGHTBOX_QUALITY = 80;
const THUMB_WIDTH = 600;
const THUMB_QUALITY = 70;

async function optimize() {
  await mkdir(OPTIMIZED_DIR, { recursive: true });
  await mkdir(THUMB_DIR, { recursive: true });

  const files = (await readdir(GALLERY_DIR)).filter((f) =>
    /\.(jpe?g|png)$/i.test(f),
  );

  console.log(`Optimizing ${files.length} images...`);

  const results = await Promise.allSettled(
    files.map(async (file) => {
      const { name } = parse(file);
      const input = join(GALLERY_DIR, file);
      const outLightbox = join(OPTIMIZED_DIR, `${name}.webp`);
      const outThumb = join(THUMB_DIR, `${name}.webp`);

      await Promise.all([
        sharp(input)
          .resize({ width: LIGHTBOX_WIDTH, withoutEnlargement: true })
          .webp({ quality: LIGHTBOX_QUALITY })
          .toFile(outLightbox),
        sharp(input)
          .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
          .webp({ quality: THUMB_QUALITY })
          .toFile(outThumb),
      ]);

      console.log(`  ✓ ${file}`);
    }),
  );

  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) {
    console.error(`\n${failed.length} failed:`);
    failed.forEach((r) => console.error(`  ${r.reason}`));
  }

  console.log(`\nDone. ${files.length - failed.length}/${files.length} optimized.`);
}

optimize();
