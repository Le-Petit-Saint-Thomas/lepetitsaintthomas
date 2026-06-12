import Image from "next/image";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";

/**
 * Full-bleed terracotta band with the white wordmark — the legacy homepage's
 * brand divider (previously desktop-only), now responsive.
 */
export function BrandBand() {
  return (
    <section className="flex w-full items-center justify-center bg-primary px-6 py-20 md:py-28">
      <AnimatedFadeUp className="w-full max-w-xl">
        <Image
          src="/logos/logo-large-white.svg"
          alt="Le Petit Saint Thomas"
          width={600}
          height={156}
          className="mx-auto h-auto w-[min(420px,80vw)]"
        />
      </AnimatedFadeUp>
    </section>
  );
}
