import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedImageReveal } from "@/components/motion/AnimatedImageReveal";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { ScrollRotateCard } from "@/components/motion/ScrollRotateCard";
import { GalleryMarquee } from "@/components/GalleryMarquee";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { StarMarkIcon, FivePointStarIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "About — Bellevoire",
  description:
    "The Bellevoire story — from a single Montmartre townhouse in 1950 to a refined collection of three Parisian retreats.",
};

export default function AboutPage() {
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          eyebrow="Since 1950"
          titleLine1="Bellevoire"
          titleLine2="Story"
          italicLine={2}
          tagline="Discover the essence of Bellevoire"
          taglineWidthPhone={200}
          imageSrc="/images/about/reception.jpg"
          imageAlt="Bellevoire reception"
        />

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] pb-[74px] md:gap-[120px] md:pt-[120px] md:pb-[120px] lg:gap-[200px] lg:pt-[200px] lg:pb-[205px]">
          {/* Welcome to Bellevoire section */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream md:gap-[60px] lg:gap-[100px]">
            <div className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-0">
              <AnimatedFadeUp className="flex flex-row items-center justify-center gap-[8px] md:gap-[10px]" yFrom={20}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <FivePointStarIcon key={i} className="h-[12px] w-[12px] text-ink" />
                ))}
              </AnimatedFadeUp>
              {/* Fixed-width block (200 phone / 300 tablet / 400 desktop): "Welcome to"
                  left-aligned + "Bellevoire" right-aligned → the bundle's staggered
                  two-line header. Lines keep left/right at every breakpoint (no phone
                  centering — the bundle has no text-align @media override here). */}
              <div className="flex w-[200px] flex-col md:w-[300px] lg:w-[400px]">
                <MotionH2 align="left">Welcome to</MotionH2>
                <MotionH2 align="right" italic delay={0.2}>Bellevoire</MotionH2>
              </div>
              <AnimatedFadeUp as="p" className="text-center font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream-4 lg:text-[16px] lg:leading-[16px]" delay={0.2}>
                The Bellevoire Story
              </AnimatedFadeUp>
            </div>

            {/* Image is full-bleed (flush-left) on phone; only the text column is padded. */}
            {/* Tablet: bundle uses a FLEX row (image `flex:1.2 0 0` with
                aspect-ratio 0.857, text `flex:1 0 0`) — the aspect+flex interaction
                resolves the image to ~50.18vw (not a clean 50vw grid track), which
                also sets the text column's x. Phone stays 1-col, desktop the 731px grid. */}
            <div className="grid w-full grid-cols-1 items-start gap-[30px] md:flex md:flex-row md:gap-0 lg:grid lg:grid-cols-[731px_1fr]">
              <AnimatedImageReveal className="relative aspect-[0.857] w-full max-w-full overflow-hidden md:w-auto md:flex-[1.2_0_0%] lg:aspect-auto lg:h-[853px] lg:w-[731px] lg:flex-none">
                {/* Bundle parallax (slope 0.111), 105%-tall layer — derived from the
                    measured clip + viewport so it tracks every breakpoint. */}
                <ParallaxImage
                  src="/images/about/woman-portrait.jpg"
                  alt="Woman portrait at Bellevoire"
                  fill
                  sizes="(min-width: 1200px) 731px, (min-width: 810px) 398px, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedFadeUp className="flex flex-col gap-[14px] px-[14px] md:flex-[1_0_0%] md:gap-[30px] md:px-0 md:pl-[30px] md:pr-[50px] lg:pl-[50px] lg:pr-[50px]" delay={0.1} xFrom={-20}>
                <h3 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  From One Dream to Three Distinct Escapes
                </h3>
                <p className="font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">
                  Founded in 1950, Bellevoire began as a single boutique retreat in Paris &mdash; a quiet escape known for its timeless charm and personalized hospitality. Rooted in a passion for elegance, comfort, and culture, what started as one address soon grew into a refined collection of uniquely Parisian experiences.
                </p>
                <div className="flex flex-col gap-[14px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  <p>Today, The Bellevoire Experience lives across three carefully curated locations, each offering its own interpretation of luxury:</p>
                  <p className="text-cream-4">Bellevoire Champs-&Eacute;lys&eacute;es &ndash; A polished stay at the heart of Parisian prestige, just steps from the Arc de Triomphe and designer avenues.</p>
                  <p className="text-cream-4">Bellevoire Saint-Germain &ndash; A soulful Left Bank retreat where literary history and artistic spirit meet understated elegance.</p>
                  <p className="text-cream-4">Bellevoire Montmartre &ndash; Bohemian charm and garden serenity tucked within the romantic hills of Paris&rsquo;s creative quarter.</p>
                  <p>Though each Bellevoire hotel tells a different story, they are united by one vision: to create beautiful, meaningful stays for travelers who seek more than just a place to sleep &mdash; they seek a feeling, a memory, a moment.</p>
                </div>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* In the Spotlight — label + the bundle's partner-logo strip: 5 logos rendered
              as ink-colored CSS mask-image shapes (sourced from bellevoire.framer.website),
              in a centered flex-wrap row (1 row desktop/tablet, 2 rows on phone). */}
          <AnimatedFadeUp as="section" className="relative z-[2] flex w-full flex-col items-center gap-[20px] bg-cream px-[14px] md:gap-[30px] md:px-[50px]">
            <p className="text-center font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">In the Spotlight</p>
            <div className="flex w-full max-w-[1340px] flex-wrap items-center justify-center gap-x-[40px] gap-y-[24px]">
              {[
                { src: "/images/about/spotlight/logo1.svg", ratio: "249 / 40" },
                { src: "/images/about/spotlight/logo2.svg", ratio: "176 / 40" },
                { src: "/images/about/spotlight/logo3.svg", ratio: "169 / 40" },
                { src: "/images/about/spotlight/logo4.svg", ratio: "100 / 40" },
                { src: "/images/about/spotlight/logo5.svg", ratio: "235 / 41" },
              ].map((logo) => (
                <span
                  key={logo.src}
                  aria-hidden
                  className="block h-[20px] bg-ink md:h-[24px]"
                  style={{
                    aspectRatio: logo.ratio,
                    WebkitMaskImage: `url(${logo.src})`,
                    maskImage: `url(${logo.src})`,
                    WebkitMaskRepeat: "no-repeat",
                    maskRepeat: "no-repeat",
                    WebkitMaskSize: "contain",
                    maskSize: "contain",
                    WebkitMaskPosition: "center",
                    maskPosition: "center",
                  }}
                />
              ))}
            </div>
          </AnimatedFadeUp>

          {/* Our History section — full-bleed bg with centered card */}
          <section className="relative z-[2] flex h-[800px] w-full items-center justify-center overflow-hidden px-[14px] md:aspect-[1.157/1] md:h-auto md:px-[50px] lg:aspect-auto lg:h-[960px]">
            <div className="absolute inset-0 z-0">
              {/* Bundle parallax bg (slope 0.111), 105%-tall layer — same as Reserve. */}
              <ParallaxImage
                src="/images/about/history-bg.jpg"
                alt="Bellevoire chandelier and drapes"
                fill
                sizes="100vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-ink/30" />
            </div>
            <ScrollRotateCard className="relative z-[1] flex w-full max-w-full flex-col justify-center gap-[14px] bg-cream p-[30px] text-ink md:h-[737px] md:gap-[30px] md:p-[50px] lg:w-[950px] lg:h-[600px]">
              <StarMarkIcon className="h-[32px] w-[40px] text-ink md:h-[40px] md:w-[50px]" />
              <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
                Our History
              </h2>
              <div className="flex flex-col gap-[10px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:flex-row md:gap-[50px] lg:text-[16px] lg:leading-[22.4px]">
                <p className="flex-1">The story of Bellevoire began in 1950, in the quiet hills of Montmartre. At the time, post-war Paris was finding its rhythm again &mdash; a city alive with music, poetry, and possibility. It was here that &Eacute;mile Laurent, a Parisian architect with a passion for heritage and hospitality, purchased a weathered townhouse with ivy-covered walls and big dreams.</p>
                <p className="flex-1">With no investors or brand vision &mdash; just heart, patience, and a deep appreciation for beauty &mdash; &Eacute;mile restored the house room by room, turning it into a sanctuary for artists, travelers, and romantics. He named it Bellevoire, a word he created to mean &ldquo;a beautiful view worth remembering.&rdquo;</p>
              </div>
              <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[400px] lg:text-[16px] lg:leading-[22.4px]">
                By the late 1960s, Bellevoire Montmartre had become known as one of Paris&rsquo;s best-kept secrets &mdash; a hotel that didn&rsquo;t feel like a hotel at all, but rather a poetic retreat filled with soul, stories, and charm.
              </p>
            </ScrollRotateCard>
          </section>

          {/* Step Into Bellevoire section */}
          <section className="relative z-[2] flex w-full flex-col gap-[60px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]">
            <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
              <MotionH2 staggerWords={false}>
                Step Into <span className="italic">Bellevoire</span>
              </MotionH2>
              <AnimatedFadeUp className="text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]" as="p" delay={0.2}>
                Explore a visual journey through our world
              </AnimatedFadeUp>
              <AnimatedFadeUp delay={0.3} className="text-[12px] leading-[12px] md:text-[12px] md:leading-[12px] lg:text-[16px] lg:leading-[16px]">
                <Link href="/gallery" className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                  <MxpSlideUnderline>View Gallery</MxpSlideUnderline>
                </Link>
              </AnimatedFadeUp>
            </header>
            <GalleryMarquee
              images={[
                { src: "/images/about/balcony-portrait.jpg", alt: "Woman portrait at the balcony" },
                { src: "/images/about/reception-2.jpg", alt: "Bellevoire reception" },
                { src: "/images/about/rooftop-dining.webp", alt: "Rooftop dining" },
                { src: "/images/about/yacht-portrait.webp", alt: "Woman portrait at yacht in the middle of the sea" },
                { src: "/images/about/montmartre-extra.jpg", alt: "Bellevoire Montmartre" },
              ]}
            />
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
