"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type CarouselItem = { src: string; title?: string; alt?: string };

/**
 * Editorial scroll-snap carousel (one slide visible). Native swipe/scroll on
 * touch; an understated control bar below the image (line markers + bordered
 * arrows) matches the site's button language. No external carousel dependency.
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

  const scrollTo = useCallback(
    (i: number) => {
      const track = trackRef.current;
      if (!track) return;
      const clamped = Math.max(0, Math.min(items.length - 1, i));
      track.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
    },
    [items.length]
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      setActive(Math.round(track.scrollLeft / track.clientWidth));
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  const arrow =
    "flex size-11 items-center justify-center border border-border bg-background text-foreground transition-colors duration-300 hover:border-primary hover:text-primary disabled:cursor-default disabled:border-border disabled:text-foreground/25 disabled:hover:border-border";

  return (
    <div className="w-full">
      <div
        ref={trackRef}
        className={cn(
          "flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          aspect
        )}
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
                <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/55 to-transparent" />
                <span className="absolute bottom-5 left-5 font-serif text-2xl italic text-white md:text-3xl">
                  {item.title}
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Control bar */}
      <div className="mt-5 flex items-center justify-between">
        {/* Line markers + counter */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            {items.map((item, i) => (
              <button
                key={item.src}
                type="button"
                aria-label={`Aller à l'image ${i + 1}`}
                aria-current={i === active}
                onClick={() => scrollTo(i)}
                className="py-2"
              >
                <span
                  className={cn(
                    "block h-px transition-all duration-300",
                    i === active ? "w-8 bg-primary" : "w-4 bg-foreground/25"
                  )}
                />
              </button>
            ))}
          </div>
          <span className="font-barlow text-xs uppercase tracking-[0.18em] text-foreground/40">
            {String(active + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
          </span>
        </div>

        {/* Arrows */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Image précédente"
            onClick={() => scrollTo(active - 1)}
            disabled={active === 0}
            className={arrow}
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Image suivante"
            onClick={() => scrollTo(active + 1)}
            disabled={active === items.length - 1}
            className={arrow}
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
