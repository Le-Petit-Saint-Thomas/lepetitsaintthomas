import Image from "next/image";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { LPSTPayPalForm } from "@/components/paypalForm";
import { cn } from "@lpst/shared-ui/utils";

export type CoffretItem = { title: string; detail?: string };

export type CoffretCardProps = {
  /** Coffret name — rendered as the serif card heading. */
  name: string;
  /** Price line (e.g. "107 €"). */
  price: string;
  /** "What's inside" list (omitted for the bespoke box). */
  items?: CoffretItem[];
  /** Free-text body used in place of `items` (bespoke box). */
  description?: string;
  buttonLabel: string;
  paypalValue: string;
  image: { src: string; alt: string };
  /** CSS object-position for the cropped banner (defaults to centered). */
  imagePosition?: string;
  /** Stagger index for the scroll-reveal. */
  index?: number;
};

/**
 * One gift box as an image-top card for the 2-up grid: a photo banner that
 * zooms gently on hover, then the serif name, the price, what's inside (or a
 * free-text blurb for the bespoke box), and the "Offrir ce coffret" PayPal
 * button pinned to the bottom so buttons align across cards whose lists differ
 * in length.
 */
export function CoffretCard({
  name,
  price,
  items,
  description,
  buttonLabel,
  paypalValue,
  image,
  imagePosition,
  index = 0,
}: CoffretCardProps) {
  return (
    <AnimatedFadeUp
      as="article"
      delay={index * 0.08}
      className="group flex h-full flex-col border border-foreground/10 bg-background transition-colors duration-500 hover:border-primary/40"
    >
      <div className="relative aspect-[3/2] overflow-hidden">
        <Image
          src={image.src}
          alt={image.alt}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          style={{ objectPosition: imagePosition }}
          className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
        />
      </div>

      <div className="flex flex-1 flex-col items-start gap-4 p-7 md:p-8">
        <h3 className="font-serif text-2xl italic leading-tight text-foreground">
          {name}
        </h3>
        <p className="font-barlow text-xl font-light text-primary">{price}</p>

        {items && items.length > 0 && (
          <ul className="w-full">
            {items.map((it, i) => (
              <li
                key={i}
                className={cn(
                  "flex flex-col gap-0.5 py-2.5",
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
          </ul>
        )}

        {description && (
          <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
            {description}
          </p>
        )}

        <div className="mt-auto pt-4">
          <LPSTPayPalForm value={paypalValue} buttonLabel={buttonLabel} />
        </div>
      </div>
    </AnimatedFadeUp>
  );
}
