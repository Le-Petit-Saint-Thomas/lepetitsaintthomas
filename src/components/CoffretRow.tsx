import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { LPSTPayPalForm } from "@/components/paypalForm";
import { cn } from "@/lib/utils";

export type CoffretItem = { title: string; detail?: string };

export type CoffretRowProps = {
  /** Coffret name — rendered as the Goudy section heading. */
  name: string;
  /** Price line (e.g. "107 €" or "Du montant de votre choix"). */
  price: string;
  /** "What's inside" list (omitted for the bespoke box). */
  items?: CoffretItem[];
  /** Free-text body used in place of `items` (bespoke box). */
  description?: string;
  buttonLabel: string;
  paypalValue: string;
  image: { src: string; alt: string };
  /** When true, the image sits on the right (desktop). */
  reverse?: boolean;
  /** Cream background tint for the alternating rhythm. */
  tinted?: boolean;
};

/**
 * One gift box presented as an editorial, About-page-style alternating row:
 * a photo on one side and, on the other, the Goudy name, the price, what's
 * inside, and the "Offrir ce coffret" PayPal button.
 */
export function CoffretRow({
  name,
  price,
  items,
  description,
  buttonLabel,
  paypalValue,
  image,
  reverse,
  tinted,
}: CoffretRowProps) {
  return (
    <Section tinted={tinted}>
      <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <AnimatedFadeUp
          className={cn(
            "relative mx-auto aspect-square w-full max-w-md overflow-hidden",
            reverse ? "lg:order-2" : "lg:order-1"
          )}
        >
          <ParallaxImage
            src={image.src}
            alt={image.alt}
            fill
            sizes="(max-width: 1024px) 90vw, 45vw"
            className="object-cover"
          />
        </AnimatedFadeUp>

        <div
          className={cn(
            "flex flex-col items-start gap-5",
            reverse ? "lg:order-1" : "lg:order-2"
          )}
        >
          <MotionH2 align="left">{name}</MotionH2>
          <AnimatedFadeUp
            as="p"
            className="font-barlow text-2xl font-light text-primary"
          >
            {price}
          </AnimatedFadeUp>

          {items && items.length > 0 && (
            <AnimatedFadeUp as="ul" className="flex w-full max-w-sm flex-col">
              {items.map((it, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex flex-col gap-0.5 py-3",
                    i > 0 && "border-t border-foreground/10"
                  )}
                >
                  <span className="font-barlow text-[15px] font-medium text-foreground">
                    {it.title}
                  </span>
                  {it.detail && (
                    <span className="font-barlow text-[13px] font-light text-foreground/55">
                      {it.detail}
                    </span>
                  )}
                </li>
              ))}
            </AnimatedFadeUp>
          )}

          {description && (
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {description}
            </AnimatedFadeUp>
          )}

          <AnimatedFadeUp className="mt-2">
            <LPSTPayPalForm value={paypalValue} buttonLabel={buttonLabel} />
          </AnimatedFadeUp>
        </div>
      </div>
    </Section>
  );
}
