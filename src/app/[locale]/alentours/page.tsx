import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { ReserveCTA } from "@/components/ReserveCTA";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { getContent } from "@/content";
import type { ActivityDetail } from "@/content";
import type { Locale } from "@/i18n/routing";

export const metadata: Metadata = {
  title: "Activities — Bellevoire",
  description:
    "Discover & Do — explore activities that connect you to the soul of Paris.",
};

// Map activity slug → dedicated /activities page image (.webp variants).
// These differ from the home-page activity cycle, which uses /images/activities/<slug>.<ext>.
const activityPageImages: Record<string, string> = {
  "swimming": "/images/activities-page/swimming.webp",
  "golf-getaways": "/images/activities-page/golf.webp",
  "in-suite-spa": "/images/activities-page/in-suite-spa.webp",
  "cultural-tours": "/images/activities-page/cultural-tours.webp",
  "cooking-masterclass": "/images/activities-page/cooking-masterclass.webp",
  "chauffeured-trips": "/images/activities-page/chauffeured-trips.webp",
  "yoga-meditation": "/images/activities-page/yoga-meditation.webp",
  "river-cruise": "/images/activities-page/river-cruise.webp",
  "air-balloon-rides": "/images/activities-page/air-balloon.webp",
  "helicopter-tour": "/images/activities-page/helicopter-tour.webp",
  "rooftop-dining": "/images/activities-page/rooftop-dining.webp",
};

export default async function ActivitiesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = getContent(locale as Locale);
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1="Discover &"
          titleLine2="Do"
          italicLine={2}
          taglineWidth={450}
          taglineWidthPhone={250}
          taglineWidthTablet={350}
          tagline="Explore activities that connect you to the soul of Paris."
          imageSrc="/images/activities-page/hero.png"
          imageAlt="Bellevoire activities"
        />

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          {/* Live the Parisian Way — stacked heading + tagline + yacht image (left-aligned, full-bleed left) */}
          <section className="relative z-[2] flex w-full flex-col items-start gap-[40px] bg-cream md:gap-[60px] lg:gap-[100px]">
            <div className="flex w-full flex-col items-start gap-[20px] px-[14px] md:px-[50px]">
              <div className="flex flex-col">
                <MotionH2 align="left">Live the</MotionH2>
                <MotionH2 align="left" italic delay={0.2}>Parisian Way</MotionH2>
              </div>
              <AnimatedFadeUp
                as="p"
                delay={0.24}
                className="w-full max-w-[340px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[500px] md:max-w-none md:text-[14px] md:leading-[19.6px] lg:text-[16px] lg:leading-[22.4px]"
              >
                Immerse yourself in timeless moments — from hidden cafés to rooftop views — through experiences crafted for every kind of traveler.
              </AnimatedFadeUp>
            </div>
            <div className="relative h-[197px] w-[90%] max-w-full overflow-hidden md:aspect-[16/9] md:h-auto md:w-[80%] lg:aspect-auto lg:h-[648px] lg:w-[1152px]">
              {/* Bundle parallax: 680px image in the 648 clip (32px overflow, top-aligned),
                  translateY -100 -> +72 across the traversal (slope ~0.111). */}
              <ParallaxImage
                src="/images/activities-page/yacht.jpg"
                alt="Woman portrait on a yacht"
                fill
                sizes="(min-width: 1152px) 1152px, (min-width: 810px) 80vw, 351px"
                className="object-cover"
                containerStyle={{ filter: "brightness(0.9)" }}
              />
            </div>
          </section>

          {/* Where Every Day is Designed for You — editorial row layouts (matches bundle 1:1) */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <header className="flex w-full flex-col">
              <MotionH2>Where Every Day is</MotionH2>
              <MotionH2 italic delay={0.2}>Designed for You</MotionH2>
            </header>

            <div className="flex w-full flex-col gap-[40px] md:gap-[60px] lg:gap-[100px]">
              {(() => {
                // Row layouts (bundle measurements at 1440 viewport, content area 1340 wide):
                // Row 0: pair  | left 645x544 short  | right 645x894 tall (50px gap)
                // Row 1: solo  | 1072x768 at left:0 (within 1340 area)
                // Row 2: pair  | left 645x874 tall   | right 645x514 short (50px gap)
                // Row 3: solo  | 938x656 right-aligned (offset right within 1340 area)
                // Row 4: pair  | left 516x538 short  | right 774x796 tall (50px gap)
                // Row 5: solo  | 938x656 center-shifted (left:201 within 1340 area)
                // Row 6: pair  | left 774x776 tall   | right 516x518 short (50px gap)
                // Mobile heights (mh) = the bundle's LIVE-MEASURED phone container heights
                // (getBoundingClientRect at 390), per activity title:
                // Swimming 245, Golf 432, In-Suite Spa 219, Cultural 416, Cooking 229,
                // Chauffeured 236, Yoga 334, River Cruise 305, Air Balloon 219,
                // Helicopter 288, Rooftop 334. (An earlier @media-CSS plan mis-stated
                // these as 359/546/… — the live render is authoritative.)
                const layouts: Array<
                  | { kind: "pair"; left: { w: number; h: number; mh: number }; right: { w: number; h: number; mh: number } }
                  | { kind: "solo"; w: number; h: number; mh: number; align: "left" | "right" | "center-shift" }
                > = [
                  { kind: "pair", left: { w: 645, h: 518, mh: 245 }, right: { w: 645, h: 852, mh: 432 } },
                  { kind: "solo", w: 1072, h: 732, mh: 219, align: "left" },
                  { kind: "pair", left: { w: 645, h: 832, mh: 416 }, right: { w: 645, h: 489, mh: 229 } },
                  { kind: "solo", w: 938, h: 625, mh: 236, align: "right" },
                  { kind: "pair", left: { w: 516, h: 513, mh: 334 }, right: { w: 774, h: 758, mh: 305 } },
                  { kind: "solo", w: 938, h: 625, mh: 219, align: "center-shift" },
                  { kind: "pair", left: { w: 774, h: 739, mh: 288 }, right: { w: 516, h: 493, mh: 334 } },
                ];

                let i = 0;
                return layouts.map((layout, ri) => {
                  if (layout.kind === "pair") {
                    const a1 = content.allActivityDetails[i];
                    const a2 = content.allActivityDetails[i + 1];
                    i += 2;
                    if (!a1 || !a2) return null;
                    return (
                      <AnimatedFadeUp
                        key={`row-${ri}`}
                        // Bundle reveals these activity card rows EAGERLY (a card entering
                        // at the viewport bottom already reads opacity 1). Pre-trigger 300px
                        // early so the fade completes before it's in view — matches the
                        // bundle and removes the false bottom-band diff. (Headings/other
                        // sections keep the conservative default; the bundle's threshold is
                        // per-element, so this is scoped to the card rows.)
                        margin="0px 0px 300px 0px"
                        className="mx-auto flex w-full max-w-[1340px] flex-col gap-[40px] md:flex-row md:items-start md:gap-[20px] lg:gap-[50px]"
                      >
                        <PairCard activity={a1} dim={layout.left} imageSrc={activityPageImages[a1.slug] ?? a1.image} mobileH={layout.left.mh} />
                        <PairCard activity={a2} dim={layout.right} imageSrc={activityPageImages[a2.slug] ?? a2.image} mobileH={layout.right.mh} />
                      </AnimatedFadeUp>
                    );
                  }
                  const a = content.allActivityDetails[i];
                  i += 1;
                  if (!a) return null;
                  // align: left -> margin-right auto; right -> margin-left auto; center-shift -> centered at tablet, offset at desktop
                  const justify =
                    layout.align === "left"
                      ? "md:mr-auto"
                      : layout.align === "right"
                      ? "md:ml-auto"
                      : "md:mx-auto lg:ml-[201px]"; // center-shift: tablet centered; desktop 251px from viewport - 50px section padding = 201px
                  return (
                    <AnimatedFadeUp key={`row-${ri}`} margin="0px 0px 300px 0px" className="mx-auto flex w-full max-w-[1340px]">
                      <SoloCard
                        activity={a}
                        w={layout.w}
                        h={layout.h}
                        imageSrc={activityPageImages[a.slug] ?? a.image}
                        justify={justify}
                        mobileH={layout.mh}
                      />
                    </AnimatedFadeUp>
                  );
                });
              })()}
            </div>
          </section>

          <ReserveCTA />
        </div>
      </main>
      <Footer />
    </>
  );
}

function CardBody({ activity }: { activity: ActivityDetail }) {
  // Mobile (bundle): stacked title + tagline + description, all left-aligned, 5px gap.
  // Tablet (md): bundle keeps stacked column layout; uses 22/24.2 h5, 14/19.6 tagline, 12/16.8 description; gap 10.
  // Desktop (lg): title on the left (~30% column), then tagline + description stacked on the right (~65% column)
  return (
    <div className="flex w-full flex-col gap-[5px] md:gap-[10px] lg:flex-row lg:items-start lg:gap-[20px]">
      <h5 className="font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:w-[35%] lg:shrink-0 lg:text-[28px] lg:leading-[30.8px]">
        {activity.title}
      </h5>
      {/* Bundle constrains the tagline+description block to a FIXED 400px at tablet (so
          the description wraps to 3 lines, NOT 2). Without this the text block is one
          line shorter per card and the rows drift up ~17px each, accumulating down the
          page. max-w-full keeps it from overflowing narrower tablet cards; lg resets to
          the flex-row column layout. */}
      <div className="flex flex-1 flex-col gap-[5px] md:max-w-[400px] lg:max-w-none md:gap-[10px]">
        <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
          {activity.tagline}
        </p>
        <p className="font-sans text-[12px] font-normal leading-[16.8px] tracking-[-0.04em] text-cream-4 lg:text-[14px] lg:leading-[19.6px]">
          {activity.description}
        </p>
      </div>
    </div>
  );
}

function PairCard({
  activity,
  imageSrc,
  dim,
  mobileH,
}: {
  activity: ActivityDetail;
  imageSrc: string;
  dim: { w: number; h: number };
  mobileH: number;
}) {
  // Tablet: bundle's tablet variant scales linearly with viewport (Framer pattern).
  // Use flex-basis (proportional widths within row) + locked aspect-ratio so cards
  // grow taller as the viewport widens between md and lg.
  const flexBasisClass: Record<number, string> = {
    645: "md:flex-[645]",
    774: "md:flex-[774]",
    516: "md:flex-[516]",
  };
  // Tablet aspect ratios = CLIP aspect (clipW/clipH), live-measured from the bundle
  // at 1000px. NOTE: measure the CLIP, not the <img> — the parallax img layer is 105%
  // taller than the clip, so img-derived aspects make the clip 5% too tall and shift
  // the crop. lg overrides with the desktop dims.
  const aspectClass: Record<string, string> = {
    "645x518": "md:aspect-[1.512]",
    "645x852": "md:aspect-[0.847]",
    "645x832": "md:aspect-[0.847]",
    "645x489": "md:aspect-[1.521]",
    "516x513": "md:aspect-[1.206]",
    "774x758": "md:aspect-[1.150]",
    "774x739": "md:aspect-[1.193]",
    "516x493": "md:aspect-[1.206]",
  };
  const desktopHeightClass: Record<number, string> = {
    518: "lg:h-[518px]",
    852: "lg:h-[852px]",
    832: "lg:h-[832px]",
    489: "lg:h-[489px]",
    513: "lg:h-[513px]",
    758: "lg:h-[758px]",
    739: "lg:h-[739px]",
    493: "lg:h-[493px]",
  };
  const desktopWidthClass: Record<number, string> = {
    645: "lg:w-[645px]",
    774: "lg:w-[774px]",
    516: "lg:w-[516px]",
  };
  return (
    <article className={`flex w-full flex-col gap-[14px] md:gap-[30px] md:basis-0 lg:gap-[30px] lg:flex-none ${flexBasisClass[dim.w] ?? "md:flex-[645]"} ${desktopWidthClass[dim.w] ?? "lg:w-[645px]"}`}>
      <div
        className={`relative h-[var(--mh)] w-full overflow-hidden md:h-auto lg:aspect-auto ${aspectClass[`${dim.w}x${dim.h}`] ?? "md:aspect-[645/518]"} ${desktopHeightClass[dim.h] ?? "lg:h-[544px]"}`}
        style={{ ["--mh" as string]: `${mobileH}px` }}
      >
        <ParallaxImage
          src={imageSrc}
          alt={activity.title}
          fill
          sizes={`(min-width: 1200px) ${dim.w}px, (min-width: 810px) 50vw, 100vw`}
          className="object-cover"
          tabletFactor={0.55}
        />
      </div>
      <CardBody activity={activity} />
    </article>
  );
}

function SoloCard({
  activity,
  imageSrc,
  w,
  h,
  justify,
  mobileH,
}: {
  activity: ActivityDetail;
  imageSrc: string;
  w: number;
  h: number;
  justify: string;
  mobileH: number;
}) {
  // Tablet: bundle scales card width as fraction of row width. row=900 at vp 1000.
  // Use percentage widths so the image grows with viewport.
  const tabletWidthClass: Record<number, string> = {
    1072: "md:w-[80%]",
    938: "md:w-[70%]",
  };
  const aspectClass: Record<string, string> = {
    "1072x732": "md:aspect-[1.68]",
    "938x625": "md:aspect-[1.765]",
  };
  const desktopWidthClass: Record<number, string> = {
    1072: "lg:w-[1072px]",
    938: "lg:w-[938px]",
  };
  const desktopHeightClass: Record<number, string> = {
    732: "lg:h-[732px]",
    625: "lg:h-[625px]",
  };
  return (
    <article className={`flex w-full flex-col gap-[14px] md:gap-[30px] lg:gap-[30px] ${tabletWidthClass[w] ?? "md:w-[80%]"} ${desktopWidthClass[w] ?? "lg:w-[1072px]"} ${justify}`}>
      <div
        className={`relative h-[var(--mh)] w-full overflow-hidden md:h-auto lg:aspect-auto ${aspectClass[`${w}x${h}`] ?? "md:aspect-[1072/732]"} ${desktopHeightClass[h] ?? "lg:h-[656px]"}`}
        style={{ ["--mh" as string]: `${mobileH}px` }}
      >
        <ParallaxImage
          src={imageSrc}
          alt={activity.title}
          fill
          sizes={`(min-width: 1340px) ${w}px, (min-width: 810px) 80vw, 100vw`}
          className="object-cover"
          tabletFactor={0.55}
        />
      </div>
      <CardBody activity={activity} />
    </article>
  );
}
