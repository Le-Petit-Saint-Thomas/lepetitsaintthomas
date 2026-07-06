import Image from "next/image";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";

export type GalleryImage = { src: string; alt: string };

/** Responsive image grid with a soft fade-up reveal and hover zoom. */
export function PhotoGallery({ images }: { images: GalleryImage[] }) {
  return (
    <div className="grid grid-cols-2 gap-1 md:grid-cols-3">
      {images.map((image, i) => (
        <AnimatedFadeUp
          key={image.src}
          delay={(i % 3) * 0.08}
          className="group relative aspect-[4/3] overflow-hidden"
        >
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(max-width: 768px) 50vw, 33vw"
            className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
          />
        </AnimatedFadeUp>
      ))}
    </div>
  );
}
