"use client";

import { useEffect, useState } from "react";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

type NavGroup = { axis: string; rooms: { label: string; anchor: string }[] };

/**
 * Sticky left menu for /gallery. Stays visible for the whole page (page-level
 * sticky column, not nested in a section) and scroll-spies the room sections so the
 * current room is highlighted as you scroll. Anchors are grouped by housing axis.
 */
export function GalleryNav({ groups }: { groups: NavGroup[] }) {
  const anchors = groups.flatMap((g) => g.rooms.map((r) => r.anchor));
  const [active, setActive] = useState<string>(anchors[0] ?? "");

  useEffect(() => {
    const sections = anchors
      .map((a) => ({ anchor: a, el: document.getElementById(a) }))
      .filter((s): s is { anchor: string; el: HTMLElement } => s.el != null);
    if (!sections.length) return;

    // Active room = the last section whose top has scrolled past the activation
    // line (30% down the viewport). Sections are stacked in `anchors` order, so
    // tops increase — walk until one is still below the line. Computed directly
    // from scroll position (not an IntersectionObserver band) so it stays correct
    // above the first section and through Lenis smooth-scrolling. 16 cheap rect
    // reads per scroll, no rAF guard that could get stuck if a frame is dropped.
    const compute = () => {
      const line = window.innerHeight * 0.3;
      let current = sections[0]!.anchor;
      for (const { anchor, el } of sections) {
        if (el.getBoundingClientRect().top <= line) current = anchor;
        else break;
      }
      setActive(current);
    };
    compute();
    window.addEventListener("scroll", compute, { passive: true });
    window.addEventListener("resize", compute);
    return () => {
      window.removeEventListener("scroll", compute);
      window.removeEventListener("resize", compute);
    };
  }, [anchors]);

  return (
    <aside className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]">
      <nav className="sticky top-[120px] flex flex-col gap-[24px]">
        {groups.map((group) => (
          <div key={group.axis} className="flex flex-col gap-[12px]">
            <span className="font-serif text-[18px] font-normal leading-[1] text-ink lg:text-[22px]">
              {group.axis}
            </span>
            {group.rooms.map((room) => (
              <a
                key={room.anchor}
                href={`#${room.anchor}`}
                aria-current={active === room.anchor ? "true" : undefined}
                className={`inline-block w-fit font-sans text-[12px] font-semibold leading-[12px] tracking-[-0.01em] text-ink transition-opacity duration-300 lg:text-[16px] lg:leading-[16px] ${
                  active === room.anchor ? "opacity-100" : "opacity-40 hover:opacity-100"
                }`}
              >
                <MxpSlideUnderline>{room.label}</MxpSlideUnderline>
              </a>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}
