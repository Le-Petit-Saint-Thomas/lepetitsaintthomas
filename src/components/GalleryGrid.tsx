"use client";

import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import type { GalleryImage } from "@/types/content";

type GalleryGridProps = {
  anchor: string;
  label: string;
  images: GalleryImage[];
  /** When set, render the filter labels INSIDE the left column at md+ (usually only on the FIRST hotel section). */
  filterLabels?: { label: string; anchor: string }[];
};

type GCell = { aspect: number; flex?: number };
type GRow = { cells: GCell[]; pct?: 100 | 80 | 50; align?: "left" | "center" | "right" };

/**
 * Per-hotel editorial gallery. The bundle is NOT a 12-col grid and NOT a flex-1
 * grid — each row is a top-aligned (items-start, ragged bottom) flex row whose
 * cells carry their own aspect-ratio AND a designed WIDTH. Verified at 1440 AND
 * 1000 (the stagger is proportional, so the same %s hold at both breakpoints):
 *   - 1-up rows: a single cell at 100% / 80% / 50% of the content column, aligned
 *     left / center / right (NOT always full-width).
 *   - 2-up rows: two cells split 50/50, 40/60 or 60/40 (NOT equal flex-1) — these
 *     are hand-placed Framer design widths, independent of the aspects.
 * 10-image hotels (Montmartre, Champs-Élysées, Saint-Germain — all 10 here):
 *   [100% L] / [50·50] / [80% L] / [50% C] / [40·60] / [80% R] / [60·40]
 * On mobile (< md) rows collapse to a single full-width column.
 */
const ROWS_BY_COUNT: Record<number, GRow[]> = {
  10: [
    { cells: [{ aspect: 1.514 }], pct: 100, align: "left" },
    { cells: [{ aspect: 1.18, flex: 50 }, { aspect: 0.784, flex: 50 }] },
    { cells: [{ aspect: 1.515 }], pct: 80, align: "left" },
    { cells: [{ aspect: 0.825 }], pct: 50, align: "center" },
    { cells: [{ aspect: 1.18, flex: 40 }, { aspect: 0.942, flex: 60 }] },
    { cells: [{ aspect: 1.515 }], pct: 80, align: "right" },
    { cells: [{ aspect: 0.942, flex: 60 }, { aspect: 1.18, flex: 40 }] },
  ],
  // 11-image fallback (not used by current content; first 6 rows match, final is a
  // 3-up). Split not yet bundle-verified — equal as a safe default.
  11: [
    { cells: [{ aspect: 1.514 }], pct: 100, align: "left" },
    { cells: [{ aspect: 1.18, flex: 50 }, { aspect: 0.784, flex: 50 }] },
    { cells: [{ aspect: 1.515 }], pct: 80, align: "left" },
    { cells: [{ aspect: 0.825 }], pct: 50, align: "center" },
    { cells: [{ aspect: 1.18, flex: 40 }, { aspect: 0.942, flex: 60 }] },
    { cells: [{ aspect: 1.515 }], pct: 80, align: "right" },
    { cells: [{ aspect: 0.942, flex: 40 }, { aspect: 1.18, flex: 40 }, { aspect: 0.78, flex: 40 }] },
  ],
};

// Literal class maps (Tailwind scans these strings statically).
const PCT_CLASS: Record<number, string> = { 100: "md:w-full", 80: "md:w-[80%]", 50: "md:w-1/2" };
const ALIGN_CLASS: Record<string, string> = { left: "", center: "md:mx-auto", right: "md:ml-auto" };
const FLEX_CLASS: Record<number, string> = { 40: "md:flex-[40]", 50: "md:flex-[50]", 60: "md:flex-[60]" };

export function GalleryGrid({ anchor, label, images, filterLabels }: GalleryGridProps) {
  return (
    <section
      id={anchor}
      className="flex w-full flex-col gap-[60px] scroll-mt-[120px] md:flex-row md:gap-x-[50px] md:gap-y-0 md:px-[50px] lg:gap-x-[100px]"
    >
      {/* Left column — sticky filter labels, only on the first hotel section, only at md+ */}
      {filterLabels ? (
        <aside className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]">
          <div className="sticky top-[120px] flex flex-col gap-[20px]">
            {filterLabels.map((f) => (
              <a
                key={f.anchor}
                href={`#${f.anchor}`}
                className="inline-block w-fit font-sans text-[12px] font-semibold leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{f.label}</MxpSlideUnderline>
              </a>
            ))}
          </div>
        </aside>
      ) : (
        <div className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]" />
      )}

      <div className="flex w-full flex-col gap-[14px] px-[14px] md:gap-[20px] md:px-0 lg:gap-[50px]">
        {/* Section heading retained for accessibility but visually hidden — bundle does not show one */}
        <h2 className="sr-only">{label}</h2>

        {(() => {
          const rows = ROWS_BY_COUNT[images.length] ?? ROWS_BY_COUNT[10]!;
          let idx = 0;
          return rows.map((row, ri) => {
            const solo = row.cells.length === 1;
            return (
              <div
                key={`${anchor}-row-${ri}`}
                className="flex w-full flex-col gap-[14px] md:flex-row md:items-start md:gap-[20px] lg:gap-[50px]"
              >
                {row.cells.map((cell, ci) => {
                  const img = images[idx++];
                  if (!img) return null;
                  // 1-up rows: designed width% + alignment. 2-up/3-up: designed flex split.
                  const sizeClass = solo
                    ? `${PCT_CLASS[row.pct ?? 100]} ${ALIGN_CLASS[row.align ?? "left"]}`
                    : FLEX_CLASS[cell.flex ?? 50];
                  return (
                    <div
                      key={`${anchor}-${ri}-${ci}`}
                      className={`relative w-full overflow-hidden ${sizeClass}`}
                      style={{ aspectRatio: String(cell.aspect) }}
                    >
                      <ParallaxImage
                        src={img.src}
                        alt={img.alt}
                        fill
                        sizes="(min-width: 768px) 50vw, 100vw"
                        className="object-cover"
                      />
                    </div>
                  );
                })}
              </div>
            );
          });
        })()}
      </div>
    </section>
  );
}
