import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ParallaxImage } from "@/components/motion/ParallaxImage";

export type FeatureCta = {
  label: string;
  href: string;
  external?: boolean;
  /** Solid terracotta button vs. quiet arrow link. */
  primary?: boolean;
};

export type FeatureRowProps = {
  title: string;
  paragraphs: string[];
  image: { src: string; alt: string; width: number; height: number };
  ctas: FeatureCta[];
  /** When true, image sits on the right (desktop). */
  reverse?: boolean;
  /** Cream background tint for alternating rhythm. */
  tinted?: boolean;
};

function Cta({ cta }: { cta: FeatureCta }) {
  if (cta.primary) {
    const cls =
      "inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary";
    return cta.external ? (
      <a href={cta.href} target="_blank" rel="noopener noreferrer" className={cls}>
        {cta.label}
      </a>
    ) : (
      <Link href={cta.href} className={cls}>
        {cta.label}
      </Link>
    );
  }
  const cls =
    "relative inline-flex font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100";
  return cta.external ? (
    <a href={cta.href} target="_blank" rel="noopener noreferrer" className={cls}>
      {cta.label}
    </a>
  ) : (
    <Link href={cta.href} className={cls}>
      {cta.label}
    </Link>
  );
}

export function FeatureRow({
  title,
  paragraphs,
  image,
  ctas,
  reverse,
  tinted,
}: FeatureRowProps) {
  return (
    <section className={cn("w-full", tinted && "bg-cream")}>
      <div className="mx-auto grid max-w-screen-2xl items-center gap-10 px-5 py-16 md:px-10 md:py-24 lg:grid-cols-2 lg:gap-16">
        {/* Image */}
        <AnimatedFadeUp
          className={cn(
            "relative mx-auto w-full max-w-md",
            reverse ? "lg:order-2" : "lg:order-1"
          )}
        >
          <div className="relative aspect-square overflow-hidden">
            <ParallaxImage
              src={image.src}
              alt={image.alt}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </div>
        </AnimatedFadeUp>

        {/* Text */}
        <div
          className={cn(
            "flex flex-col items-start gap-6",
            reverse ? "lg:order-1" : "lg:order-2"
          )}
        >
          <MotionH2 align="left">{title}</MotionH2>
          <div className="flex flex-col gap-4">
            {paragraphs.map((p, i) => (
              <AnimatedFadeUp
                as="p"
                key={i}
                delay={0.05 * i}
                className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
              >
                {p}
              </AnimatedFadeUp>
            ))}
          </div>
          <AnimatedFadeUp className="mt-2 flex flex-wrap items-center gap-5">
            {ctas.map((cta) => (
              <Cta key={cta.label} cta={cta} />
            ))}
          </AnimatedFadeUp>
        </div>
      </div>
    </section>
  );
}
