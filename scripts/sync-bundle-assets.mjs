#!/usr/bin/env node
// Copy canonical Framer assets from the local bundle into the clone's public/images.
// Run: node scripts/sync-bundle-assets.mjs

import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const BUNDLE_IMG = "/Users/maximebourmaud/LePetitSaintThomas/bellevoire_bundle/framerusercontent.com/images";
const PUBLIC = resolve(process.cwd(), "public");

// Bundle hash → clone path. Sources are the exact `framerusercontent.com/images/<hash>.<ext>` filenames.
const MAP = [
  // Home — Hero & banners
  ["bimyiU5RnafEI9aZIoQlMDyoE8.jpg", "images/hero-bg.jpg"],
  ["NAGUw3JCkLxPRp2nlHVgvwlqnw.jpeg", "images/about-main.jpeg"],
  ["HzkWON3mAk2LAcXjOwj91UdeQE.jpeg", "images/banner-seaside.jpeg"],
  ["UebJjv5HqeH9BbS2vvCAQMhkef0.jpg", "images/banner-yacht.jpg"],
  ["WxpSVkj47GADm53wgBTIxwmZ4.jpeg", "images/reserve-interiors.jpeg"],

  // Home — Hotels (thumb + main per hotel, exactly as bundle home renders)
  ["6zgNQPBu6nSlTolYyxikrcuExgc.jpeg", "images/hotels/montmartre-thumb.jpeg"],
  ["ZIBJmzCY6VGPiNepdMldyGNlSzM.jpeg", "images/hotels/montmartre-main.jpeg"],
  ["aSCFdfmwOADV13PuGzCeceF4gkg.jpeg", "images/hotels/champs-elysees-thumb.jpeg"],
  ["5sUtbjecLyUyqFRP05MQJ0HL8.png", "images/hotels/champs-elysees-main.png"],
  ["7lZEJulYshVkyJPt6wF31ZdlhAc.png", "images/hotels/saint-germain-thumb.png"],
  ["mgh47vznla2Yi37PKMRsseJduPY.png", "images/hotels/saint-germain-main.png"],

  // Home — Services (4 cards used on home)
  ["lKpDzeIuywTEJsw0tNeb31HcvHQ.jpeg", "images/services/private-chef.jpeg"],
  ["y4uceA2nsmLqcTmGk7OOUF9vDYo.jpeg", "images/services/boarding-assistance.jpeg"],
  ["xkqcmy2HLpAureaxizpjN81R1MU.jpeg", "images/services/personal-concierge.jpeg"],
  ["zZ4K9ayzKsj7b1UKbge8VFh5R4.jpeg", "images/services/chauffeur-driven.jpeg"],

  // Home — Activities (the home cycle uses these 7 in this order)
  ["UTcP4hldfHVaWsX46MV8CVhdkPM.jpeg", "images/activities/swimming.jpeg"],
  ["uRDiS8PpAugANsW7r5xQZ3VlIY.jpeg", "images/activities/golf-getaways.jpeg"],
  ["w1xwwBzV2NH2o15Z3qHmE1fQuGg.png", "images/activities/in-suite-spa.png"],
  ["lSfcubxbpglB5Fu4Ve6fWXKPQbQ.webp", "images/activities/cultural-tours.webp"],
  ["daykgghqMCkN9fs1BjQHznEtFvs.jpeg", "images/activities/cooking-masterclass.jpeg"],
  ["tfc3l1kxBrlnTUdG6t4HGYTSAg.jpeg", "images/activities/chauffeured-trips.jpeg"],
  ["6X0HrVK3z49zJwe8mGsIXdBqg0.png", "images/activities/yoga-meditation.png"],

  // Home — Gallery (5-image marquee) — bundle uses these
  ["mgh47vznla2Yi37PKMRsseJduPY.png", "images/gallery/portrait.png"],
  ["zfh2GCofPbzUPk7J28hhrCN5VY.png", "images/gallery/hotel-location.png"],
  ["ILX86l8DzwamsuuoB9il7eIIun4.jpg", "images/gallery/bellevoire.jpg"],
  ["WxpSVkj47GADm53wgBTIxwmZ4.jpeg", "images/gallery/view.png"], // bundle reuses interior shot here; alt slot
  ["7Dr62IzVoJL9CUXSTqBxz9zmWo.png", "images/gallery/gate.jpg"], // parallax leaf — closest fit; review

  // /about
  ["W1XgIuB1SYsE9eOF2KHPjYxVf4.jpg", "images/about-hero.jpg"],
  ["QAHcSVIw8ZgzlnD2xxzKHF8gY.jpg", "images/about/woman-portrait.jpg"],
  ["qqQubCjFS3NUY8esZwbbqZ68wsw.jpg", "images/about/history-bg.jpg"],
  ["B6p2PMeBl5p1PGGrEKUk8V1Kg.webp", "images/about/rooftop-dining.webp"],
  ["swtbLWyXNIycAeRAxVOsTmk8QFA.webp", "images/about/yacht-portrait.webp"],
  ["hTyQ2eVak1RQHAvmeLUIxoO4s.jpg", "images/about/montmartre-extra.jpg"],

  // /services — hero + two-up gallery + extra service cards
  ["IKKL4XdIzKpuipr5jahxzvzOq4.png", "images/services-page/hero.png"],
  ["8orgR1ndcRGjpSq6gApciIVUesA.jpeg", "images/services-page/gallery-1.jpeg"],
  ["vpoMa7Y5J72I4Kzbr5GlRTQZA.png", "images/services-page/gallery-2.png"],
  ["JDbnB5zVVw492BfB0p9I7xTxwo.jpeg", "images/services/concierge.jpeg"],
  ["z8twcAWLbc51hNJwelIUXFejY.jpeg", "images/services/spa-wellness.jpeg"],
  ["EqH2HM0oK0muVLKYbivnSdbesi4.jpeg", "images/services/petite-cafe.jpeg"],
  ["o7esP8asWnxjeZHFNmdqCnNI.jpeg", "images/services/photography-styling.jpeg"],
  ["sdPCPrHlPopUWA29nAG4FN56iV0.jpeg", "images/services/event-hosting.jpeg"],

  // /activities — hero + yacht banner + 11-activity .webp set
  ["xHrpl10rrhJXhNP2G64IiMKs138.png", "images/activities-page/hero.png"],
  ["LVFNgxAaeLxzsT9UnzfXOUxHzc.jpg", "images/activities-page/yacht.jpg"],
  ["61V5LcstY05WrHKQtYttPFInaxU.webp", "images/activities-page/swimming.webp"],
  ["kkkWjWPWH2jyiKt9eWVMSQ9yS7w.webp", "images/activities-page/golf.webp"],
  ["XhE4QtpYgXIQ9Z4LF5IKkOax9s.webp", "images/activities-page/in-suite-spa.webp"],
  ["lSfcubxbpglB5Fu4Ve6fWXKPQbQ.webp", "images/activities-page/cultural-tours.webp"],
  ["7dZXTjSdxn5WoDsBR6iV8cgdC3Y.webp", "images/activities-page/cooking-masterclass.webp"],
  ["3hy1i1m4rgQDzKA8JLihHUPd9g.webp", "images/activities-page/chauffeured-trips.webp"],
  ["T22V3Xmz3fmQGw8JfqxLrE0YClI.webp", "images/activities-page/yoga-meditation.webp"],
  ["swtbLWyXNIycAeRAxVOsTmk8QFA.webp", "images/activities-page/river-cruise.webp"],
  ["iJLPqYqiFahn3GibzLf0nWrOMqk.webp", "images/activities-page/air-balloon.webp"],
  ["rKhCqBnMIjGBmPuFBrTjokh2Q.webp", "images/activities-page/helicopter-tour.webp"],
  ["B6p2PMeBl5p1PGGrEKUk8V1Kg.webp", "images/activities-page/rooftop-dining.webp"],

  // /contact
  ["I6F7ghg58J2A0K2W5x4yJamQKg.jpg", "images/contact-hero.jpg"],

  // /gallery — Montmartre 10
  ["89u50nGK9tMgo5E99LK3OCXi6s.png", "images/gallery/montmartre/01.png"],
  ["6zgNQPBu6nSlTolYyxikrcuExgc.jpeg", "images/gallery/montmartre/02.jpeg"],
  ["ZIBJmzCY6VGPiNepdMldyGNlSzM.jpeg", "images/gallery/montmartre/03.jpeg"],
  ["Deweh2EFhwDKzY1MChPfThClkk.jpeg", "images/gallery/montmartre/04.jpeg"],
  ["40r9Co4spyejhs10CyzKOY9QnY.jpeg", "images/gallery/montmartre/05.jpeg"],
  ["WxpSVkj47GADm53wgBTIxwmZ4.jpeg", "images/gallery/montmartre/06.jpeg"],
  ["VVHoIQ6vvLEpnylDspD1N2ldtjc.jpeg", "images/gallery/montmartre/07.jpeg"],
  ["aBAIVgABnQNJiJXZLpfkXmdNK3c.jpeg", "images/gallery/montmartre/08.jpeg"],
  ["8orgR1ndcRGjpSq6gApciIVUesA.jpeg", "images/gallery/montmartre/09.jpeg"],
  ["tonXqKxJPWZEc3n2F5ULufRaOg.jpeg", "images/gallery/montmartre/10.jpeg"],

  // /gallery — Champs-Élysées 10
  ["6oKphEcAqzpygQ0Mc38PI3J9Ptc.png", "images/gallery/champs-elysees/01.png"],
  ["aSCFdfmwOADV13PuGzCeceF4gkg.jpeg", "images/gallery/champs-elysees/02.jpeg"],
  ["5sUtbjecLyUyqFRP05MQJ0HL8.png", "images/gallery/champs-elysees/03.png"],
  ["IXJgy5DSV1HQLkgvovHxUaOs0k.png", "images/gallery/champs-elysees/04.png"],
  ["YKKFeFU2qCfDdtrq0Z5zOGBxiLA.png", "images/gallery/champs-elysees/05.png"],
  ["AbA6wZGOKobdcArBIOxfP485Gg.jpeg", "images/gallery/champs-elysees/06.jpeg"],
  ["9BQvevxfbA54mVxX3Up3Pf90.jpeg", "images/gallery/champs-elysees/07.jpeg"],
  ["BXcJ6xvHGqlx4Kmr1217yT2HIg0.jpeg", "images/gallery/champs-elysees/08.jpeg"],
  ["8s1kZ5F0YciLJgo3IXgWFvuIeYQ.jpeg", "images/gallery/champs-elysees/09.jpeg"],
  ["eZ4LllXbMZ97zXgY4oxjNJhqFo.jpeg", "images/gallery/champs-elysees/10.jpeg"],

  // /gallery — Saint-Germain 9 (bundle showed 9 + 1 parallax leaf)
  ["7lZEJulYshVkyJPt6wF31ZdlhAc.png", "images/gallery/saint-germain/01.png"],
  ["mgh47vznla2Yi37PKMRsseJduPY.png", "images/gallery/saint-germain/02.png"],
  ["A141IBg56RCewXkzizgxatZfq4.png", "images/gallery/saint-germain/03.png"],
  ["qnDem3zwXIqcyfWZ2eLsxnNOs.png", "images/gallery/saint-germain/04.png"],
  ["mlY2pRAkSxWxcgRyfrlNZpuwOY.png", "images/gallery/saint-germain/05.png"],
  ["RSESciG2lzYbnEzN2QDWBwY15Vk.png", "images/gallery/saint-germain/06.png"],
  ["njt5vh5swgrBarp94OPpBeHf3E.png", "images/gallery/saint-germain/07.png"],
  ["aFyn2aQJSUcatQKKBQP25k16kpo.png", "images/gallery/saint-germain/08.png"],
  ["spTeX0WrTdLaRnWoJeEgNbcW4o.png", "images/gallery/saint-germain/09.png"],

  // /hotels/bellevoire-montmartre detail page
  ["89u50nGK9tMgo5E99LK3OCXi6s.png", "images/hotels/montmartre/hero.png"],
  ["6zgNQPBu6nSlTolYyxikrcuExgc.jpeg", "images/hotels/montmartre/img2.jpeg"],
  ["Deweh2EFhwDKzY1MChPfThClkk.jpeg", "images/hotels/montmartre/img3.jpeg"],
  ["40r9Co4spyejhs10CyzKOY9QnY.jpeg", "images/hotels/montmartre/rooms.jpeg"],
  ["aBAIVgABnQNJiJXZLpfkXmdNK3c.jpeg", "images/hotels/montmartre/gallery-01.jpeg"],
  ["8orgR1ndcRGjpSq6gApciIVUesA.jpeg", "images/hotels/montmartre/gallery-02.jpeg"],
  ["tonXqKxJPWZEc3n2F5ULufRaOg.jpeg", "images/hotels/montmartre/gallery-03.jpeg"],
  ["mKXHTb7ihXgejxvPcdmS49mYSJs.png", "images/hotels/montmartre/design-tone.png"],

  // /hotels/bellevoire-champs-elysees detail page
  ["6oKphEcAqzpygQ0Mc38PI3J9Ptc.png", "images/hotels/champs-elysees/hero.png"],
  ["aSCFdfmwOADV13PuGzCeceF4gkg.jpeg", "images/hotels/champs-elysees/img1.jpeg"],
  ["5sUtbjecLyUyqFRP05MQJ0HL8.png", "images/hotels/champs-elysees/img2.png"],
  ["IXJgy5DSV1HQLkgvovHxUaOs0k.png", "images/hotels/champs-elysees/img3.png"],
  ["YKKFeFU2qCfDdtrq0Z5zOGBxiLA.png", "images/hotels/champs-elysees/rooms.png"],
  ["BXcJ6xvHGqlx4Kmr1217yT2HIg0.jpeg", "images/hotels/champs-elysees/gallery-01.jpeg"],
  ["8s1kZ5F0YciLJgo3IXgWFvuIeYQ.jpeg", "images/hotels/champs-elysees/gallery-02.jpeg"],
  ["eZ4LllXbMZ97zXgY4oxjNJhqFo.jpeg", "images/hotels/champs-elysees/gallery-03.jpeg"],
  ["zfh2GCofPbzUPk7J28hhrCN5VY.png", "images/hotels/champs-elysees/design-tone.png"],

  // /hotels/bellevoire-saint-germain detail page
  ["7Dr62IzVoJL9CUXSTqBxz9zmWo.png", "images/hotels/saint-germain/hero.png"],
  ["7lZEJulYshVkyJPt6wF31ZdlhAc.png", "images/hotels/saint-germain/img1.png"],
  ["mgh47vznla2Yi37PKMRsseJduPY.png", "images/hotels/saint-germain/img2.png"],
  ["A141IBg56RCewXkzizgxatZfq4.png", "images/hotels/saint-germain/img3.png"],
  ["qnDem3zwXIqcyfWZ2eLsxnNOs.png", "images/hotels/saint-germain/rooms.png"],
  ["njt5vh5swgrBarp94OPpBeHf3E.png", "images/hotels/saint-germain/gallery-01.png"],
  ["aFyn2aQJSUcatQKKBQP25k16kpo.png", "images/hotels/saint-germain/gallery-02.png"],
  ["spTeX0WrTdLaRnWoJeEgNbcW4o.png", "images/hotels/saint-germain/gallery-03.png"],
  ["5AfC2BfktKawmjJA3vZarM0I8fQ.png", "images/hotels/saint-germain/design-tone.png"],

  // Decorative parallax leaf branch (used on /gallery hero right side)
  ["7Dr62IzVoJL9CUXSTqBxz9zmWo.png", "images/decor/leaf-branch.png"],
];

let copied = 0, missing = 0, alreadyOk = 0;

for (const [src, dst] of MAP) {
  // Strip query strings such as `?scale-down-to=1024` if present
  const srcPath = `${BUNDLE_IMG}/${src}`;
  const dstPath = `${PUBLIC}/${dst}`;
  if (!existsSync(srcPath)) {
    console.warn(`MISSING SRC: ${src}`);
    missing++;
    continue;
  }
  mkdirSync(dirname(dstPath), { recursive: true });
  copyFileSync(srcPath, dstPath);
  copied++;
}

console.log(`\nDone. copied=${copied} missing=${missing} unchanged=${alreadyOk}`);
