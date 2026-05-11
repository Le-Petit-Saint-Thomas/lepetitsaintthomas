#!/usr/bin/env node
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

const ASSETS = [
  // /about
  { url: 'https://framerusercontent.com/images/W1XgIuB1SYsE9eOF2KHPjYxVf4.jpg?scale-down-to=2048', path: 'public/images/about/reception.jpg' },
  { url: 'https://framerusercontent.com/images/QAHcSVIw8ZgzlnD2xxzKHF8gY.jpg', path: 'public/images/about/woman-portrait.jpg' },
  { url: 'https://framerusercontent.com/images/qqQubCjFS3NUY8esZwbbqZ68wsw.jpg', path: 'public/images/about/interior.jpg' },
  { url: 'https://framerusercontent.com/images/B6p2PMeBl5p1PGGrEKUk8V1Kg.webp?scale-down-to=2048', path: 'public/images/about/rooftop-dining.webp' },
  { url: 'https://framerusercontent.com/images/swtbLWyXNIycAeRAxVOsTmk8QFA.webp?scale-down-to=2048', path: 'public/images/about/yacht-portrait.webp' },
  { url: 'https://framerusercontent.com/images/hTyQ2eVak1RQHAvmeLUIxoO4s.jpg?scale-down-to=2048', path: 'public/images/about/montmartre-extra.jpg' },

  // /activities — additional images
  { url: 'https://framerusercontent.com/images/xHrpl10rrhJXhNP2G64IiMKs138.png?scale-down-to=2048', path: 'public/images/activities-page/hero.png' },
  { url: 'https://framerusercontent.com/images/LVFNgxAaeLxzsT9UnzfXOUxHzc.jpg?scale-down-to=2048', path: 'public/images/activities-page/img1.jpg' },
  { url: 'https://framerusercontent.com/images/61V5LcstY05WrHKQtYttPFInaxU.webp?scale-down-to=2048', path: 'public/images/activities-page/img2.webp' },
  { url: 'https://framerusercontent.com/images/kkkWjWPWH2jyiKt9eWVMSQ9yS7w.webp?scale-down-to=2048', path: 'public/images/activities-page/img3.webp' },
  { url: 'https://framerusercontent.com/images/XhE4QtpYgXIQ9Z4LF5IKkOax9s.webp?scale-down-to=2048', path: 'public/images/activities-page/img4.webp' },
  { url: 'https://framerusercontent.com/images/7dZXTjSdxn5WoDsBR6iV8cgdC3Y.webp?scale-down-to=2048', path: 'public/images/activities-page/img5.webp' },

  // /services — additional images (small icons + extra images)
  { url: 'https://framerusercontent.com/images/8orgR1ndcRGjpSq6gApciIVUesA.jpeg?scale-down-to=2048', path: 'public/images/services-page/hero.jpeg' },
  { url: 'https://framerusercontent.com/images/IKKL4XdIzKpuipr5jahxzvzOq4.png', path: 'public/images/services-page/icon-1.png' },
  { url: 'https://framerusercontent.com/images/vpoMa7Y5J72I4Kzbr5GlRTQZA.png', path: 'public/images/services-page/icon-2.png' },

  // /gallery — additional gallery images
  { url: 'https://framerusercontent.com/images/89u50nGK9tMgo5E99LK3OCXi6s.png?scale-down-to=2048', path: 'public/images/gallery-extra/img1.png' },
  { url: 'https://framerusercontent.com/images/Deweh2EFhwDKzY1MChPfThClkk.jpeg?scale-down-to=2048', path: 'public/images/gallery-extra/img2.jpeg' },
  { url: 'https://framerusercontent.com/images/40r9Co4spyejhs10CyzKOY9QnY.jpeg?scale-down-to=2048', path: 'public/images/gallery-extra/img3.jpeg' },
  { url: 'https://framerusercontent.com/images/VVHoIQ6vvLEpnylDspD1N2ldtjc.jpeg?scale-down-to=2048', path: 'public/images/gallery-extra/img4.jpeg' },

  // /contact
  { url: 'https://framerusercontent.com/images/I6F7ghg58J2A0K2W5x4yJamQKg.jpg?scale-down-to=2048', path: 'public/images/contact-hero.jpg' },

  // /hotels/champs-elysees — gallery
  { url: 'https://framerusercontent.com/images/6oKphEcAqzpygQ0Mc38PI3J9Ptc.png?scale-down-to=2048', path: 'public/images/hotels/champs-elysees/img1.png' },
  { url: 'https://framerusercontent.com/images/IXJgy5DSV1HQLkgvovHxUaOs0k.png?scale-down-to=2048', path: 'public/images/hotels/champs-elysees/img2.png' },
  { url: 'https://framerusercontent.com/images/YKKFeFU2qCfDdtrq0Z5zOGBxiLA.png?scale-down-to=2048', path: 'public/images/hotels/champs-elysees/img3.png' },
  { url: 'https://framerusercontent.com/images/AbA6wZGOKobdcArBIOxfP485Gg.jpeg?scale-down-to=2048', path: 'public/images/hotels/champs-elysees/img4.jpeg' },
  { url: 'https://framerusercontent.com/images/9BQvevxfbA54mVxX3Up3Pf90.jpeg?scale-down-to=2048', path: 'public/images/hotels/champs-elysees/img5.jpeg' },

  // /hotels/saint-germain — gallery
  { url: 'https://framerusercontent.com/images/7Dr62IzVoJL9CUXSTqBxz9zmWo.png?scale-down-to=2048', path: 'public/images/hotels/saint-germain/img1.png' },
  { url: 'https://framerusercontent.com/images/A141IBg56RCewXkzizgxatZfq4.png?scale-down-to=2048', path: 'public/images/hotels/saint-germain/img2.png' },
  { url: 'https://framerusercontent.com/images/qnDem3zwXIqcyfWZ2eLsxnNOs.png?scale-down-to=2048', path: 'public/images/hotels/saint-germain/img3.png' },
  { url: 'https://framerusercontent.com/images/mlY2pRAkSxWxcgRyfrlNZpuwOY.png?scale-down-to=2048', path: 'public/images/hotels/saint-germain/img4.png' },
  { url: 'https://framerusercontent.com/images/RSESciG2lzYbnEzN2QDWBwY15Vk.png?scale-down-to=2048', path: 'public/images/hotels/saint-germain/img5.png' },

  // /hotels/montmartre — extra gallery (some are reused from home page)
  { url: 'https://framerusercontent.com/images/Deweh2EFhwDKzY1MChPfThClkk.jpeg?scale-down-to=2048', path: 'public/images/hotels/montmartre/img2.jpeg' },
  { url: 'https://framerusercontent.com/images/40r9Co4spyejhs10CyzKOY9QnY.jpeg?scale-down-to=2048', path: 'public/images/hotels/montmartre/img3.jpeg' },
];

async function exists(p) { try { await access(p); return true; } catch { return false; } }
async function downloadOne({ url, path }) {
  const fullPath = join(ROOT, path);
  if (await exists(fullPath)) return { path, status: 'cached' };
  await mkdir(dirname(fullPath), { recursive: true });
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(fullPath, buf);
  return { path, status: 'downloaded', bytes: buf.length };
}
async function batchDownload(items, batchSize = 4) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const settled = await Promise.allSettled(batch.map(downloadOne));
    settled.forEach((s, j) => {
      const item = batch[j];
      if (s.status === 'fulfilled') {
        const { status, bytes } = s.value;
        const sizeStr = bytes ? ` (${(bytes/1024).toFixed(0)} KB)` : '';
        console.log(`  [${status}] ${item.path}${sizeStr}`);
        results.push({ ...item, ...s.value });
      } else {
        console.error(`  [FAILED] ${item.path}: ${s.reason?.message || s.reason}`);
        results.push({ ...item, status: 'failed', error: s.reason?.message });
      }
    });
  }
  return results;
}
const start = Date.now();
console.log(`Downloading ${ASSETS.length} additional page assets...`);
const results = await batchDownload(ASSETS, 4);
const ok = results.filter(r => r.status === 'downloaded' || r.status === 'cached').length;
const failed = results.filter(r => r.status === 'failed').length;
console.log(`\nDone in ${((Date.now()-start)/1000).toFixed(1)}s — ok: ${ok}, failed: ${failed}`);
if (failed) process.exit(1);
