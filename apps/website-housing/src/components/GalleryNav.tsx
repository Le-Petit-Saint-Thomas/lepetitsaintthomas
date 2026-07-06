"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

type NavGroup = { axis: string; rooms: { label: string; anchor: string }[] };

/**
 * Room menu for /gallery, in two shapes sharing one scroll-spy:
 *  - md+   : a sticky left column (housing axis → rooms), current room highlighted.
 *  - mobile: a compact dropdown pinned under the header. It shows the current room
 *            and opens a grouped list to jump. Like the main navbar it auto-hides on
 *            scroll-down and slides back in on scroll-up.
 * Active room = the last section whose top has scrolled past 30% of the viewport.
 */
export function GalleryNav({ groups }: { groups: NavGroup[] }) {
  const anchors = useMemo(() => groups.flatMap((g) => g.rooms.map((r) => r.anchor)), [groups]);
  const [active, setActive] = useState<string>(anchors[0] ?? "");
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(60);

  // Measure the collapsed bar so we can slide it fully off the top (its own height
  // plus the 70px header) when hidden.
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    setBarH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const sections = anchors
      .map((a) => ({ anchor: a, el: document.getElementById(a) }))
      .filter((s): s is { anchor: string; el: HTMLElement } => s.el != null);
    if (!sections.length) return;

    // Sections are stacked in `anchors` order, so tops increase — walk until one is
    // still below the activation line. Computed directly from scroll position so it
    // stays correct above the first section and through Lenis smooth-scrolling.
    const compute = () => {
      const line = window.innerHeight * 0.3;
      let current = sections[0]!.anchor;
      for (const { anchor, el } of sections) {
        if (el.getBoundingClientRect().top <= line) current = anchor;
        else break;
      }
      setActive(current);
    };

    // Auto-hide the mobile bar on scroll-down / reveal on scroll-up, mirroring the
    // main navbar (same 6px jitter threshold and 120px top guard).
    let prevY = window.scrollY;
    const onScroll = () => {
      compute();
      const y = window.scrollY;
      const delta = y - prevY;
      prevY = y;
      setOpen(false);
      if (Math.abs(delta) < 6) return;
      if (delta > 0 && y > 120) setHidden(true);
      else if (delta < 0) setHidden(false);
    };
    compute();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", compute);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", compute);
    };
  }, [anchors]);

  const activeRoom = groups
    .flatMap((g) => g.rooms.map((r) => ({ ...r, axis: g.axis })))
    .find((r) => r.anchor === active);

  return (
    <>
      {/* Mobile — dropdown pinned under the 70px header, auto-hiding like the navbar.
          Slide via a CSS transition on an inline transform (no rAF/JS-animated value),
          so the hidden state always applies even if a frame loop is throttled. */}
      <div
        ref={barRef}
        style={{ transform: hidden ? `translateY(-${barH + 70}px)` : "translateY(0)" }}
        className="sticky top-[70px] z-20 mb-[14px] transition-transform duration-[450ms] ease-[cubic-bezier(0.65,0,0.35,1)] md:hidden"
      >
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-[12px] border-y border-ink/15 bg-cream px-[14px] py-[12px] text-left text-ink"
        >
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-serif text-[12px] leading-[1.2] text-ink/50">
              {activeRoom?.axis}
            </span>
            <span className="truncate font-sans text-[15px] font-semibold leading-[1.2]">
              {activeRoom?.label}
            </span>
          </span>
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className={`h-[16px] w-[16px] shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {open ? (
          <nav
            aria-label="Gallery"
            className="absolute inset-x-0 top-full flex max-h-[65vh] flex-col gap-[18px] overflow-y-auto border-b border-ink/15 bg-cream px-[14px] py-[16px] shadow-[0_12px_24px_-12px_rgba(0,0,0,0.25)]"
          >
            {groups.map((group) => (
              <div key={group.axis} className="flex flex-col gap-[10px]">
                <span className="font-serif text-[16px] font-normal leading-[1] text-ink">{group.axis}</span>
                {group.rooms.map((room) => (
                  <a
                    key={room.anchor}
                    href={`#${room.anchor}`}
                    onClick={() => setOpen(false)}
                    aria-current={active === room.anchor ? "true" : undefined}
                    className={`font-sans text-[14px] font-semibold leading-[1] tracking-[-0.01em] text-ink transition-opacity duration-200 ${
                      active === room.anchor ? "opacity-100" : "opacity-50"
                    }`}
                  >
                    {room.label}
                  </a>
                ))}
              </div>
            ))}
          </nav>
        ) : null}
      </div>

      {/* md+ — sticky left column */}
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
    </>
  );
}
