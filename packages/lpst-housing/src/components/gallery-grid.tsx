'use client';

import { motion, useReducedMotion } from 'framer-motion';

import { ParallaxImage } from '@/components/motion/parallax-image';
import { buildGalleryRows } from '@/lib/gallery-layout';
import type { GalleryImage } from '@/types/content';

interface GalleryGridProps {
  anchor: string;
  label: string;
  images: GalleryImage[];
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Per-section editorial gallery. The bundle is NOT a 12-col grid and NOT a flex-1
 * grid — each row is a top-aligned (items-start, ragged bottom) flex row whose cells
 * carry a designed WIDTH:
 *   - 1-up rows: a single cell at 100% / 80% / 50% of the content column, aligned
 *     left / center / right (NOT always full-width).
 *   - 2-up rows: two cells split 50/50, 40/60 or 60/40 (NOT equal flex-1).
 * The 7-row PATTERN is the bundle's verified editorial cadence; we TILE it to any
 * image count (sections range 3–25 photos): cycle the pattern, consuming images until
 * they run out. A trailing 2-up row with a single leftover image collapses to a solo.
 *
 * Cell HEIGHT follows the photo's NATURAL aspect ratio (img.aspect) — so nothing is
 * cropped and the photos keep their authenticity. The designed `aspect` on each cell
 * is only the fallback when a photo's ratio is unknown. Rows stay top-aligned, so a
 * portrait next to a landscape gives the bundle's intended ragged bottom edge.
 * On mobile (< md) every row collapses to a single full-width column.
 */
// Literal class maps (Tailwind scans these strings statically).
const PCT_CLASS = new Map<number, string>([
  [100, 'md:w-full'],
  [50, 'md:w-1/2'],
  [80, 'md:w-[80%]'],
]);

const ALIGN_CLASS = new Map<string, string>([
  ['center', 'md:mx-auto'],
  ['left', ''],
  ['right', 'md:ml-auto'],
]);

const FLEX_CLASS = new Map<number, string>([
  [40, 'md:flex-[40]'],
  [50, 'md:flex-[50]'],
  [60, 'md:flex-[60]'],
]);

// Portrait photos in a solo (1-up) slot would otherwise become full-bleed-tall; cap
// their width so the full image still reads at a comfortable height.
const PORTRAIT_SOLO = 'md:w-[46%] md:mx-auto';

/** Tile PATTERN to exactly `count` images. */
export const GalleryGrid = ({ anchor, label, images }: GalleryGridProps) => {
  const reduce = useReducedMotion();
  const rows = buildGalleryRows(images.length);

  return (
    <section
      id={anchor}
      className="flex w-full min-w-0 scroll-mt-[120px] flex-col gap-[14px] md:gap-[20px] lg:gap-[50px]"
    >
      {/* Section heading retained for accessibility but visually hidden — the left anchors label the sections */}
      <h2 className="sr-only">{label}</h2>

      {rows.map((row, ri) => {
        const solo = row.cells.length === 1;

        return (
          <div
            key={`${anchor}-row-${ri}`}
            className="flex w-full flex-col gap-[14px] md:flex-row md:items-start md:gap-[20px] lg:gap-[50px]"
          >
            {row.cells.map((cell, ci) => {
              const img = images[row.startIndex + ci];

              if (!img) {
                return null;
              }

              const ratio = img.aspect ?? cell.aspect;
              const portrait = ratio < 1;
              // 1-up rows: designed width% + alignment, but cap portraits. 2-up: designed flex split.
              let sizeClass = FLEX_CLASS.get(cell.flex ?? 50);

              if (solo) {
                sizeClass = portrait
                  ? PORTRAIT_SOLO
                  : `${PCT_CLASS.get(row.pct ?? 100)} ${ALIGN_CLASS.get(row.align ?? 'left')}`;
              }

              return (
                <div
                  key={`${anchor}-${ri}-${ci}`}
                  className={`relative w-full overflow-hidden ${sizeClass}`}
                  style={{ aspectRatio: String(ratio) }}
                >
                  <motion.div
                    className="absolute inset-0"
                    initial={reduce ? false : { opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ amount: 0.2, once: true }}
                    transition={{ duration: 1.2, ease: EASE }}
                  >
                    <ParallaxImage
                      src={img.src}
                      alt={img.alt}
                      fill
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="object-cover"
                    />
                  </motion.div>
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
};
