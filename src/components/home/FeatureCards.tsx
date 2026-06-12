import Image from "next/image";
import Link from "next/link";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";

type Card = {
  title: string;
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
    title: "Restaurant",
    href: "/restaurant",
    src: "/photos/home/restaurant-menu.jpg",
    width: 1068,
    height: 1600,
  },
  {
    title: "Traiteur",
    href: "/catering",
    src: "/photos/home/catering-menu.jpg",
    width: 5464,
    height: 8192,
  },
  {
    title: "Hébergements",
    href: "https://www.leclosdupetitsaintthomas.com/",
    src: "/photos/home/villa-menu.jpg",
    width: 4000,
    height: 6000,
    external: true,
  },
];

function CardInner({ card }: { card: Card }) {
  return (
    <div className="group relative block aspect-[3/4] overflow-hidden">
      <Image
        src={card.src}
        alt={card.title}
        fill
        sizes="(max-width: 768px) 100vw, 33vw"
        className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-black/30 transition-colors duration-500 group-hover:bg-black/10" />
      <span className="absolute inset-0 flex items-center justify-center text-center font-serif text-3xl italic text-white md:text-4xl">
        {card.title}
      </span>
    </div>
  );
}

export function FeatureCards() {
  return (
    <section className="mx-auto w-full max-w-screen-2xl px-5 py-16 md:px-10 md:py-24">
      <div className="grid gap-4 md:grid-cols-3 md:gap-6">
        {CARDS.map((card, i) => (
          <AnimatedFadeUp key={card.title} delay={i * 0.1}>
            {card.external ? (
              <a href={card.href} target="_blank" rel="noopener noreferrer">
                <CardInner card={card} />
              </a>
            ) : (
              <Link href={card.href}>
                <CardInner card={card} />
              </Link>
            )}
          </AnimatedFadeUp>
        ))}
      </div>
    </section>
  );
}
