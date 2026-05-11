#!/usr/bin/env node
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

const ASSETS = [
  // Hero background
  { url: 'https://framerusercontent.com/images/bimyiU5RnafEI9aZIoQlMDyoE8.jpg', path: 'public/images/hero-bg.jpg' },

  // About large image
  { url: 'https://framerusercontent.com/images/NAGUw3JCkLxPRp2nlHVgvwlqnw.jpeg', path: 'public/images/about-main.jpeg' },

  // Hotels — 3 hotels × 2 images each (small thumb + large showcase)
  { url: 'https://framerusercontent.com/images/6zgNQPBu6nSlTolYyxikrcuExgc.jpeg', path: 'public/images/hotels/montmartre-thumb.jpeg' },
  { url: 'https://framerusercontent.com/images/ZIBJmzCY6VGPiNepdMldyGNlSzM.jpeg', path: 'public/images/hotels/montmartre-main.jpeg' },
  { url: 'https://framerusercontent.com/images/aSCFdfmwOADV13PuGzCeceF4gkg.jpeg', path: 'public/images/hotels/champs-elysees-thumb.jpeg' },
  { url: 'https://framerusercontent.com/images/5sUtbjecLyUyqFRP05MQJ0HL8.png', path: 'public/images/hotels/champs-elysees-main.png' },
  { url: 'https://framerusercontent.com/images/7lZEJulYshVkyJPt6wF31ZdlhAc.png', path: 'public/images/hotels/saint-germain-thumb.png' },
  { url: 'https://framerusercontent.com/images/mgh47vznla2Yi37PKMRsseJduPY.png', path: 'public/images/hotels/saint-germain-main.png' },

  // Services — 4 service images
  { url: 'https://framerusercontent.com/images/lKpDzeIuywTEJsw0tNeb31HcvHQ.jpeg?scale-down-to=2048', path: 'public/images/services/private-chef.jpeg' },
  { url: 'https://framerusercontent.com/images/y4uceA2nsmLqcTmGk7OOUF9vDYo.jpeg?scale-down-to=1024', path: 'public/images/services/boarding-assistance.jpeg' },
  { url: 'https://framerusercontent.com/images/xkqcmy2HLpAureaxizpjN81R1MU.jpeg?scale-down-to=1024', path: 'public/images/services/personal-concierge.jpeg' },
  { url: 'https://framerusercontent.com/images/zZ4K9ayzKsj7b1UKbge8VFh5R4.jpeg?scale-down-to=1024', path: 'public/images/services/chauffeur-driven.jpeg' },

  // Banner images
  { url: 'https://framerusercontent.com/images/HzkWON3mAk2LAcXjOwj91UdeQE.jpeg', path: 'public/images/banner-seaside.jpeg' },
  { url: 'https://framerusercontent.com/images/UebJjv5HqeH9BbS2vvCAQMhkef0.jpg', path: 'public/images/banner-yacht.jpg' },

  // Activities — 7 images
  { url: 'https://framerusercontent.com/images/UTcP4hldfHVaWsX46MV8CVhdkPM.jpeg?scale-down-to=2048', path: 'public/images/activities/swimming.jpeg' },
  { url: 'https://framerusercontent.com/images/uRDiS8PpAugANsW7r5xQZ3VlIY.jpeg?scale-down-to=2048', path: 'public/images/activities/golf-getaways.jpeg' },
  { url: 'https://framerusercontent.com/images/w1xwwBzV2NH2o15Z3qHmE1fQuGg.png?scale-down-to=2048', path: 'public/images/activities/in-suite-spa.png' },
  { url: 'https://framerusercontent.com/images/lSfcubxbpglB5Fu4Ve6fWXKPQbQ.webp?scale-down-to=2048', path: 'public/images/activities/cultural-tours.webp' },
  { url: 'https://framerusercontent.com/images/daykgghqMCkN9fs1BjQHznEtFvs.jpeg?scale-down-to=2048', path: 'public/images/activities/cooking-masterclass.jpeg' },
  { url: 'https://framerusercontent.com/images/tfc3l1kxBrlnTUdG6t4HGYTSAg.jpeg?scale-down-to=2048', path: 'public/images/activities/chauffeured-trips.jpeg' },
  { url: 'https://framerusercontent.com/images/6X0HrVK3z49zJwe8mGsIXdBqg0.png?scale-down-to=2048', path: 'public/images/activities/yoga-meditation.png' },

  // Gallery — 5 unique images
  { url: 'https://framerusercontent.com/images/sISN5am0D42967KgF1MBgZtyvms.jpg?scale-down-to=2048', path: 'public/images/gallery/gate.jpg' },
  { url: 'https://framerusercontent.com/images/7t1Bj5Gkk2gdxZtwoXpejunf9xI.png?scale-down-to=2048', path: 'public/images/gallery/view.png' },
  // mgh47vznla2Yi37PKMRsseJduPY.png reused — handled above as saint-germain-main, gallery alt uses portrait
  { url: 'https://framerusercontent.com/images/mgh47vznla2Yi37PKMRsseJduPY.png?scale-down-to=2048', path: 'public/images/gallery/portrait.png' },
  { url: 'https://framerusercontent.com/images/zfh2GCofPbzUPk7J28hhrCN5VY.png?scale-down-to=2048', path: 'public/images/gallery/hotel-location.png' },
  { url: 'https://framerusercontent.com/images/ILX86l8DzwamsuuoB9il7eIIun4.jpg', path: 'public/images/gallery/bellevoire.jpg' },

  // Reserve Your Stay
  { url: 'https://framerusercontent.com/images/WxpSVkj47GADm53wgBTIxwmZ4.jpeg', path: 'public/images/reserve-interiors.jpeg' },

  // Carousel arrows (used by Framer gallery)
  { url: 'https://framerusercontent.com/images/6tTbkXggWgQCAJ4DO2QEdXXmgM.svg', path: 'public/images/icons/arrow-back.svg' },
  { url: 'https://framerusercontent.com/images/11KSGbIZoRSg4pjdnUoif6MKHI.svg', path: 'public/images/icons/arrow-next.svg' },

  // Favicons
  { url: 'https://framerusercontent.com/images/AzlB6HZacgz1mecLVFd3QnCqJnM.svg', path: 'public/seo/favicon-1.svg' },
  { url: 'https://framerusercontent.com/images/hdYPy2J7QbpyCYtFC4VUGW13ytI.svg', path: 'public/seo/favicon-2.svg' }
];

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function downloadOne({ url, path }) {
  const fullPath = join(ROOT, path);
  if (await exists(fullPath)) {
    return { path, status: 'cached' };
  }
  await mkdir(dirname(fullPath), { recursive: true });
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; bellevoire-clone-script)' }
  });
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
        results.push({ ...item, status, bytes });
      } else {
        console.error(`  [FAILED] ${item.path}: ${s.reason?.message || s.reason}`);
        results.push({ ...item, status: 'failed', error: s.reason?.message });
      }
    });
  }
  return results;
}

const start = Date.now();
console.log(`Downloading ${ASSETS.length} assets...`);
const results = await batchDownload(ASSETS, 4);
const downloaded = results.filter(r => r.status === 'downloaded').length;
const cached = results.filter(r => r.status === 'cached').length;
const failed = results.filter(r => r.status === 'failed').length;
console.log(`\nDone in ${((Date.now()-start)/1000).toFixed(1)}s — downloaded: ${downloaded}, cached: ${cached}, failed: ${failed}`);
if (failed) process.exit(1);
