"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type CarouselItem = { src: string; title?: string; alt?: string };

/**
 * Lightweight scroll-snap carousel (one slide visible). Native swipe/scroll on
 * touch, arrow buttons + dots on desktop. No external carousel dependency.
 */
export function Carousel({
  items,
  aspect = "aspect-[4/3]",
}: {
  items: CarouselItem[];
  aspect?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const scrollTo = useCallback((i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(items.length - 1, i));
    track.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
  }, [items.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      setActive(i);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="relative w-full">
      <div
        ref={trackRef}
        className={`flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${aspect}`}
        data-lenis-prevent
      >
        {items.map((item) => (
          <div
            key={item.src}
            className="relative h-full w-full shrink-0 snap-center"
          >
            <Image
              src={item.src}
              alt={item.alt ?? item.title ?? ""}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
            {item.title && (
              <>
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
                <span className="absolute bottom-5 left-5 font-serif text-2xl italic text-white md:text-3xl">
                  {item.title}
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Arrows */}
      <button
        type="button"
        aria-label="Image précédente"
        onClick={() => scrollTo(active - 1)}
        className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center bg-white/85 text-foreground transition-colors hover:bg-white disabled:opacity-0"
        disabled={active === 0}
      >
        <ChevronLeft className="size-5" />
      </button>
      <button
        type="button"
        aria-label="Image suivante"
        onClick={() => scrollTo(active + 1)}
        className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center bg-white/85 text-foreground transition-colors hover:bg-white disabled:opacity-0"
        disabled={active === items.length - 1}
      >
        <ChevronRight className="size-5" />
      </button>

      {/* Dots */}
      <div className="mt-4 flex justify-center gap-2">
        {items.map((item, i) => (
          <button
            key={item.src}
            type="button"
            aria-label={`Aller à l'image ${i + 1}`}
            aria-current={i === active}
            onClick={() => scrollTo(i)}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === active ? "w-6 bg-primary" : "w-1.5 bg-foreground/25"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
