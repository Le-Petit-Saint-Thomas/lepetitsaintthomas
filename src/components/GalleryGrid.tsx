"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import type { GalleryImage } from "@/types/content";

type GalleryGridProps = {
  anchor: string;
  label: string;
  images: GalleryImage[];
  /** When set, render the housing-grouped anchors INSIDE the left column at md+ (usually only on the FIRST section). */
  navGroups?: { axis: string; rooms: { label: string; anchor: string }[] }[];
};

type GCell = { aspect: number; flex?: number };
type GRow = { cells: GCell[]; pct?: 100 | 80 | 50; align?: "left" | "center" | "right" };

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
const PATTERN: GRow[] = [
  { cells: [{ aspect: 1.514 }], pct: 100, align: "left" },
  { cells: [{ aspect: 1.18, flex: 50 }, { aspect: 0.784, flex: 50 }] },
  { cells: [{ aspect: 1.515 }], pct: 80, align: "left" },
  { cells: [{ aspect: 0.825 }], pct: 50, align: "center" },
  { cells: [{ aspect: 1.18, flex: 40 }, { aspect: 0.942, flex: 60 }] },
  { cells: [{ aspect: 1.515 }], pct: 80, align: "right" },
  { cells: [{ aspect: 0.942, flex: 60 }, { aspect: 1.18, flex: 40 }] },
];

// Literal class maps (Tailwind scans these strings statically).
const PCT_CLASS: Record<number, string> = { 100: "md:w-full", 80: "md:w-[80%]", 50: "md:w-1/2" };
const ALIGN_CLASS: Record<string, string> = { left: "", center: "md:mx-auto", right: "md:ml-auto" };
const FLEX_CLASS: Record<number, string> = { 40: "md:flex-[40]", 50: "md:flex-[50]", 60: "md:flex-[60]" };
// Portrait photos in a solo (1-up) slot would otherwise become full-bleed-tall; cap
// their width so the full image still reads at a comfortable height.
const PORTRAIT_SOLO = "md:w-[46%] md:mx-auto";

/** Tile PATTERN to exactly `count` images. */
function buildRows(count: number): GRow[] {
  const rows: GRow[] = [];
  let placed = 0;
  let p = 0;
  while (placed < count) {
    const tmpl = PATTERN[p % PATTERN.length]!;
    const remaining = count - placed;
    if (tmpl.cells.length <= remaining) {
      rows.push(tmpl);
      placed += tmpl.cells.length;
    } else {
      // Only a 2-up template can overshoot (remaining === 1): collapse to a solo.
      rows.push({ cells: [{ aspect: tmpl.cells[0]!.aspect }], pct: 100, align: "left" });
      placed += 1;
    }
    p++;
  }
  return rows;
}

export function GalleryGrid({ anchor, label, images, navGroups }: GalleryGridProps) {
  const reduce = useReducedMotion();
  const rows = buildRows(images.length);
  let idx = 0;
  return (
    <section
      id={anchor}
      className="flex w-full flex-col gap-[60px] scroll-mt-[120px] md:flex-row md:gap-x-[50px] md:gap-y-0 md:px-[50px] lg:gap-x-[100px]"
    >
      {/* Left column — sticky housing-grouped anchors, only on the first section, only at md+ */}
      {navGroups ? (
        <aside className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]">
          <div className="sticky top-[120px] flex flex-col gap-[24px]">
            {navGroups.map((group) => (
              <div key={group.axis} className="flex flex-col gap-[12px]">
                <span className="font-serif text-[18px] font-normal leading-[1] text-ink lg:text-[22px]">{group.axis}</span>
                {group.rooms.map((room) => (
                  <a
                    key={room.anchor}
                    href={`#${room.anchor}`}
                    className="inline-block w-fit font-sans text-[12px] font-semibold leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
                  >
                    <MxpSlideUnderline>{room.label}</MxpSlideUnderline>
                  </a>
                ))}
              </div>
            ))}
          </div>
        </aside>
      ) : (
        <div className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]" />
      )}

      <div className="flex w-full flex-col gap-[14px] px-[14px] md:gap-[20px] md:px-0 lg:gap-[50px]">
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
                const img = images[idx++];
                if (!img) return null;
                const ratio = img.aspect ?? cell.aspect;
                const portrait = ratio < 1;
                // 1-up rows: designed width% + alignment, but cap portraits. 2-up: designed flex split.
                const sizeClass = solo
                  ? portrait
                    ? PORTRAIT_SOLO
                    : `${PCT_CLASS[row.pct ?? 100]} ${ALIGN_CLASS[row.align ?? "left"]}`
                  : FLEX_CLASS[cell.flex ?? 50];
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
                      viewport={{ once: true, amount: 0.2 }}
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
      </div>
    </section>
  );
}
