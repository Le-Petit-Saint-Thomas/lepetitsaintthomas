import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedImageReveal } from "@/components/motion/AnimatedImageReveal";
import { ScrollRotateCard } from "@/components/motion/ScrollRotateCard";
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
              <div className="flex flex-col">
                <MotionH2 align="left">Welcome to</MotionH2>
                <MotionH2 align="right" italic delay={0.12}>Bellevoire</MotionH2>
              </div>
              <AnimatedFadeUp as="p" className="text-center font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink md:text-[16px] md:leading-[16px]" delay={0.2}>
                The Bellevoire Story
              </AnimatedFadeUp>
            </div>

            <div className="grid w-full grid-cols-1 items-start gap-[30px] px-[14px] md:grid-cols-[50vw_1fr] md:gap-0 md:px-0 lg:grid-cols-[731px_1fr]">
              <AnimatedImageReveal className="relative h-[455px] w-full max-w-full overflow-hidden md:h-[58vw] md:w-[50vw] lg:h-[853px] lg:w-[731px]">
                <Image
                  src="/images/about/woman-portrait.jpg"
                  alt="Woman portrait at Bellevoire"
                  fill
                  sizes="(min-width: 1200px) 731px, (min-width: 810px) 398px, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedFadeUp className="flex flex-col gap-[14px] md:gap-[30px] md:pr-[2px] md:pl-[2px] lg:max-w-[520px] lg:pr-[50px] lg:pl-[30px]" delay={0.1} xFrom={-20}>
                <h3 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  From One Dream to Three Distinct Escapes
                </h3>
                <p className="font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">
                  Founded in 1950, Bellevoire began as a single boutique retreat in Paris &mdash; a quiet escape known for its timeless charm and personalized hospitality. Rooted in a passion for elegance, comfort, and culture, what started as one address soon grew into a refined collection of uniquely Parisian experiences.
                </p>
                <div className="flex flex-col gap-[14px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  <p>Today, The Bellevoire Experience lives across three carefully curated locations, each offering its own interpretation of luxury:</p>
                  <p>Bellevoire Champs-&Eacute;lys&eacute;es &ndash; A polished stay at the heart of Parisian prestige, just steps from the Arc de Triomphe and designer avenues.</p>
                  <p>Bellevoire Saint-Germain &ndash; A soulful Left Bank retreat where literary history and artistic spirit meet understated elegance.</p>
                  <p>Bellevoire Montmartre &ndash; Bohemian charm and garden serenity tucked within the romantic hills of Paris&rsquo;s creative quarter.</p>
                  <p>Though each Bellevoire hotel tells a different story, they are united by one vision: to create beautiful, meaningful stays for travelers who seek more than just a place to sleep &mdash; they seek a feeling, a memory, a moment.</p>
                </div>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* In the Spotlight — small press-logos row (matches bundle Section - Spotlight, 70h) */}
          <AnimatedFadeUp as="section" className="relative z-[2] flex w-full flex-col items-center gap-[20px] bg-cream px-[14px] md:gap-[30px] md:px-[50px]">
            <p className="text-center font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink md:text-[16px] md:leading-[16px]">In the Spotlight</p>
            <div className="flex w-full flex-row flex-wrap items-center justify-center gap-x-[40px] gap-y-[24px] md:gap-x-[40px] md:gap-y-[24px]">
              {[
                { name: "Logoipsum", className: "font-serif text-[18px] leading-[20px] md:text-[22px]", width: "w-[124px] md:w-[149px]" },
                { name: "LOGO", className: "font-sans text-[16px] tracking-[0.2em] leading-[20px] md:text-[20px]", width: "w-[89px] md:w-[106px]" },
                { name: "IPSUM", className: "font-serif italic text-[20px] leading-[20px] md:text-[24px]", width: "w-[83px] md:w-[101px]" },
                { name: "LOGO", className: "font-sans font-bold text-[16px] leading-[20px] md:text-[20px]", width: "w-[50px] md:w-[60px]" },
                { name: "LOGOIPSUM", className: "font-serif text-[16px] leading-[20px] md:text-[20px]", width: "w-[117px] md:w-[139px]" },
              ].map((logo, i) => (
                <span key={i} className={`${logo.className} ${logo.width} text-center text-ink`}>{logo.name}</span>
              ))}
            </div>
          </AnimatedFadeUp>

          {/* Our History section — full-bleed bg with centered card */}
          <section className="relative z-[2] flex h-[800px] w-full items-center justify-center overflow-hidden px-[14px] md:aspect-[1.157/1] md:h-auto md:px-[50px] lg:aspect-auto lg:h-[960px]">
            <div className="absolute inset-0 z-0">
              <Image
                src="/images/about/history-bg.jpg"
                alt="Bellevoire chandelier and drapes"
                fill
                sizes="100vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-ink/30" />
            </div>
            <ScrollRotateCard className="relative z-[1] flex w-full max-w-full flex-col gap-[20px] bg-cream p-[20px] text-ink md:h-[737px] md:gap-[30px] md:p-[50px] lg:w-[950px] lg:h-[600px]">
              <StarMarkIcon className="h-[32px] w-[40px] text-ink md:h-[40px] md:w-[50px]" />
              <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
                Our History
              </h2>
              <div className="flex flex-col gap-[20px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:flex-row md:gap-[50px] lg:text-[16px] lg:leading-[22.4px]">
                <p className="flex-1">The story of Bellevoire began in 1950, in the quiet hills of Montmartre. At the time, post-war Paris was finding its rhythm again &mdash; a city alive with music, poetry, and possibility. It was here that &Eacute;mile Laurent, a Parisian architect with a passion for heritage and hospitality, purchased a weathered townhouse with ivy-covered walls and big dreams.</p>
                <p className="flex-1">With no investors or brand vision &mdash; just heart, patience, and a deep appreciation for beauty &mdash; &Eacute;mile restored the house room by room, turning it into a sanctuary for artists, travelers, and romantics. He named it Bellevoire, a word he created to mean &ldquo;a beautiful view worth remembering.&rdquo;</p>
              </div>
              <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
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
            <div className="w-full overflow-hidden">
              <div className="flex w-max animate-marquee gap-[10px]">
                {(() => {
                  const aboutMarquee = [
                    { src: "/images/about/balcony-portrait.jpg", alt: "Woman portrait at the balcony" },
                    { src: "/images/about/reception-2.jpg", alt: "Bellevoire reception" },
                    { src: "/images/about/rooftop-dining.webp", alt: "Rooftop dining" },
                    { src: "/images/about/yacht-portrait.webp", alt: "Woman portrait at yacht in the middle of the sea" },
                    { src: "/images/about/montmartre-extra.jpg", alt: "Bellevoire Montmartre" },
                  ];
                  const looped = [...aboutMarquee, ...aboutMarquee, ...aboutMarquee, ...aboutMarquee];
                  return looped.map((img, i) => (
                    <div
                      key={`${img.src}-${i}`}
                      className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[33vw] md:w-[40vw] lg:h-[476px] lg:w-[576px]"
                    >
                      <Image
                        src={img.src}
                        alt={img.alt}
                        fill
                        sizes="(min-width: 1200px) 576px, (min-width: 810px) 400px, 290px"
                        className="object-cover"
                      />
                    </div>
                  ));
                })()}
              </div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
