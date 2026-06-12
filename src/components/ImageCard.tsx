import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Editorial image card: full-bleed cover image, soft dark scrim that lifts on
 * hover, slow hover zoom, and an optional Goudy label centered over it. The
 * site's standard way of presenting a labelled photo (home cards, room grids).
 */
export function ImageCard({
  src,
  alt,
  label,
  aspect = "aspect-[4/5]",
  sizes = "(max-width: 768px) 100vw, 33vw",
  className,
}: {
  src: string;
  alt: string;
  label?: string;
  aspect?: string;
  sizes?: string;
  className?: string;
}) {
  return (
    <div className={cn("group relative block overflow-hidden", aspect, className)}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-black/25 transition-colors duration-500 group-hover:bg-black/10" />
      {label && (
        <span className="absolute inset-0 flex items-center justify-center text-center font-serif text-2xl italic text-white md:text-3xl">
          {label}
        </span>
      )}
    </div>
  );
}
