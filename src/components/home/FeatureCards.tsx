import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";

type Card = {
  key: "restaurant" | "catering" | "housing";
  href: string;
  src: string;
  width: number;
  height: number;
  external?: boolean;
};

// Same three entries (and destinations) as the legacy homepage cards, but now
// rendered responsively so they appear on mobile too (legacy hid them <lg).
const CARDS: Card[] = [
  {
    key: "restaurant",
    href: "/restaurant",
    src: "/photos/home/restaurant-menu.jpg",
    width: 1068,
    height: 1600,
  },
  {
    key: "catering",
    href: "/catering",
    src: "/photos/home/catering-menu.jpg",
    width: 5464,
    height: 8192,
  },
  {
    key: "housing",
    href: "https://www.leclosdupetitsaintthomas.com/",
    src: "/photos/home/housing-card.jpg",
    width: 800,
    height: 1200,
    external: true,
  },
];

function CardInner({ card, title }: { card: Card; title: string }) {
  return (
    <div className="group relative block aspect-[3/4] overflow-hidden">
      <Image
        src={card.src}
        alt={title}
        fill
        sizes="(max-width: 768px) 100vw, 33vw"
        className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-black/30 transition-colors duration-500 group-hover:bg-black/10" />
      <span className="absolute inset-0 flex items-center justify-center text-center font-serif text-3xl italic text-white md:text-4xl">
        {title}
      </span>
    </div>
  );
}

export async function FeatureCards() {
  const t = await getTranslations("home");
  return (
    <section className="mx-auto w-full max-w-screen-2xl px-5 py-16 md:px-10 md:py-24">
      <div className="grid gap-4 md:grid-cols-3 md:gap-6">
        {CARDS.map((card, i) => {
          const title = t(`cards.${card.key}`);
          return (
            <AnimatedFadeUp key={card.key} delay={i * 0.1}>
              {card.external ? (
                <a href={card.href} target="_blank" rel="noopener noreferrer">
                  <CardInner card={card} title={title} />
                </a>
              ) : (
                <Link href={card.href}>
                  <CardInner card={card} title={title} />
                </Link>
              )}
            </AnimatedFadeUp>
          );
        })}
      </div>
    </section>
  );
}
