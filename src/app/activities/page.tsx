import type { Metadata } from "next";
import Image from "next/image";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { ReserveCTA } from "@/components/ReserveCTA";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { allActivityDetails } from "@/lib/content";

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

export default function ActivitiesPage() {
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1="Discover &"
          titleLine2="Do"
          italicLine={2}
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
                <MotionH2 align="left" italic delay={0.12}>Parisian Way</MotionH2>
              </div>
              <AnimatedFadeUp
                as="p"
                delay={0.24}
                className="w-full max-w-full font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[500px] md:text-[14px] md:leading-[19.6px] lg:text-[16px] lg:leading-[22.4px]"
              >
                Immerse yourself in timeless moments — from hidden cafés to rooftop views — through experiences crafted for every kind of traveler.
              </AnimatedFadeUp>
            </div>
            <div className="relative h-[197px] w-[351px] max-w-full overflow-hidden md:aspect-[16/9] md:h-auto md:w-[80%] lg:aspect-auto lg:h-[648px] lg:w-[1152px]">
              <Image
                src="/images/activities-page/yacht.jpg"
                alt="Woman portrait on a yacht"
                fill
                sizes="(min-width: 1152px) 1152px, (min-width: 810px) 80vw, 351px"
                className="object-cover"
              />
            </div>
          </section>

          {/* Where Every Day is Designed for You — editorial row layouts (matches bundle 1:1) */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <header className="flex w-full flex-col">
              <MotionH2>Where Every Day is</MotionH2>
              <MotionH2 italic delay={0.12}>Designed for You</MotionH2>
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
                // Mobile heights (mh) come from bundle measurements at 390px viewport (362 content width).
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
                    const a1 = allActivityDetails[i];
                    const a2 = allActivityDetails[i + 1];
                    i += 2;
                    if (!a1 || !a2) return null;
                    return (
                      <AnimatedFadeUp
                        key={`row-${ri}`}
                        className="mx-auto flex w-full max-w-[1340px] flex-col gap-[40px] md:flex-row md:items-start md:gap-[20px] lg:gap-[50px]"
                      >
                        <PairCard activity={a1} dim={layout.left} imageSrc={activityPageImages[a1.slug] ?? a1.image} mobileH={layout.left.mh} />
                        <PairCard activity={a2} dim={layout.right} imageSrc={activityPageImages[a2.slug] ?? a2.image} mobileH={layout.right.mh} />
                      </AnimatedFadeUp>
                    );
                  }
                  const a = allActivityDetails[i];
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
                    <AnimatedFadeUp key={`row-${ri}`} className="mx-auto flex w-full max-w-[1340px]">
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

function CardBody({ activity }: { activity: (typeof allActivityDetails)[number] }) {
  // Mobile (bundle): stacked title + tagline + description, all left-aligned, 5px gap.
  // Tablet (md): bundle keeps stacked column layout; uses 22/24.2 h5, 14/19.6 tagline, 12/16.8 description; gap 10.
  // Desktop (lg): title on the left (~30% column), then tagline + description stacked on the right (~65% column)
  return (
    <div className="flex w-full flex-col gap-[5px] md:gap-[10px] lg:flex-row lg:items-start lg:gap-[20px]">
      <h5 className="font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:w-[35%] lg:shrink-0 lg:text-[28px] lg:leading-[30.8px]">
        {activity.title}
      </h5>
      <div className="flex flex-1 flex-col gap-[5px] md:gap-[10px]">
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
  activity: (typeof allActivityDetails)[number];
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
  // Tablet uses bundle's tablet variant aspect ratios (designed at 810vp), then
  // lg overrides with the desktop dims. The aspects are derived from bundle's
  // tablet design dims (345/207, 345/395 etc.) — NOT desktop aspects.
  const aspectClass: Record<string, string> = {
    "645x518": "md:aspect-[345/207]",
    "645x852": "md:aspect-[345/395]",
    "645x832": "md:aspect-[345/377]",
    "645x489": "md:aspect-[345/192]",
    "516x513": "md:aspect-[276/211]",
    "774x758": "md:aspect-[414/349]",
    "774x739": "md:aspect-[414/332]",
    "516x493": "md:aspect-[276/194]",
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
        <Image
          src={imageSrc}
          alt={activity.title}
          fill
          sizes={`(min-width: 1200px) ${dim.w}px, (min-width: 810px) 50vw, 100vw`}
          className="object-cover"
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
  activity: (typeof allActivityDetails)[number];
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
    "1072x732": "md:aspect-[1072/725]",
    "938x625": "md:aspect-[938/619]",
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
        <Image
          src={imageSrc}
          alt={activity.title}
          fill
          sizes={`(min-width: 1340px) ${w}px, (min-width: 810px) 80vw, 100vw`}
          className="object-cover"
        />
      </div>
      <CardBody activity={activity} />
    </article>
  );
}
