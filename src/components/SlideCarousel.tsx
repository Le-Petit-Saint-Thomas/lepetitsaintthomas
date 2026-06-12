"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type CarouselItem = { src: string; title?: string; alt?: string };

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Editorial crossfade carousel. The image fills the frame; the controls live
 * *inside* it (Goudy caption, minimal arrows, a segmented progress bar) so it
 * reads as a magazine spread rather than a bolted-on widget. Swipe on touch,
 * arrows/segments on desktop. No external carousel dependency.
 */
export function Carousel({
  items,
  aspect = "aspect-[4/5]",
}: {
  items: CarouselItem[];
  aspect?: string;
}) {
  const [active, setActive] = useState(0);
  const startX = useRef<number | null>(null);

  const go = (i: number) => setActive((i + items.length) % items.length);
  const item = items[active];

  const onPointerDown = (e: React.PointerEvent) => {
    startX.current = e.clientX;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (dx < -50) go(active + 1);
    else if (dx > 50) go(active - 1);
  };

  const arrow =
    "flex size-9 items-center justify-center border border-white/45 text-white backdrop-blur-sm transition-colors duration-300 hover:bg-white hover:text-ink";

  return (
    <div
      className={cn(
        "relative w-full touch-pan-y select-none overflow-hidden",
        aspect
      )}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={active}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 0.7, ease: EASE }, scale: { duration: 6, ease: "linear" } }}
        >
          <Image
            src={item.src}
            alt={item.alt ?? item.title ?? ""}
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
            draggable={false}
          />
        </motion.div>
      </AnimatePresence>

      {/* Bottom scrim for control legibility */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

      {/* Caption */}
      {item.title && (
        <span className="pointer-events-none absolute bottom-8 left-6 font-serif text-2xl italic text-white md:text-3xl">
          {item.title}
        </span>
      )}

      {/* Arrows */}
      <div className="absolute bottom-8 right-6 flex gap-2">
        <button
          type="button"
          aria-label="Image précédente"
          onClick={() => go(active - 1)}
          className={arrow}
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Image suivante"
          onClick={() => go(active + 1)}
          className={arrow}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      {/* Segmented progress bar */}
      <div className="absolute inset-x-0 bottom-0 flex gap-1.5 px-4 pb-4">
        {items.map((it, i) => (
          <button
            key={it.src}
            type="button"
            aria-label={`Aller à l'image ${i + 1}`}
            aria-current={i === active}
            onClick={() => go(i)}
            className="group h-3 flex-1"
          >
            <span className="block h-0.5 w-full bg-white/30">
              <span
                className={cn(
                  "block h-full bg-white transition-all duration-500",
                  i === active ? "w-full" : "w-0"
                )}
              />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
