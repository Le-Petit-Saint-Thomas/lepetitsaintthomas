import { getTranslations, setRequestLocale } from 'next-intl/server';

import { Footer } from '@/components/footer';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { Nav } from '@/components/nav';
import { ReserveCTA } from '@/components/reserve-cta';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import type { ActivityDetail } from '@/content';
import { getItineraryTeasers } from '@/content/itinerary-guides';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'activitiesPage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/activities',
    title: t('metaTitle'),
  });
};

const CardBody = ({ activity }: { activity: ActivityDetail }) => (
  // Mobile (bundle): stacked title + tagline + description, all left-aligned, 5px gap.
  // Tablet (md): bundle keeps stacked column layout; uses 22/24.2 h5, 14/19.6 tagline, 12/16.8 description; gap 10.
  // Desktop (lg): title on the left (~30% column), then tagline + description stacked on the right (~65% column)
  <div className="flex w-full flex-col gap-[5px] md:gap-[10px] lg:flex-row lg:items-start lg:gap-[20px]">
    <h5 className="text-ink font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] md:text-[22px] md:leading-[24.2px] lg:w-[35%] lg:shrink-0 lg:text-[28px] lg:leading-[30.8px]">
      {activity.title}
    </h5>
    {/* Bundle constrains the tagline+description block to a FIXED 400px at tablet (so
          the description wraps to 3 lines, NOT 2). Without this the text block is one
          line shorter per card and the rows drift up ~17px each, accumulating down the
          page. max-w-full keeps it from overflowing narrower tablet cards; lg resets to
          the flex-row column layout. */}
    <div className="flex flex-1 flex-col gap-[5px] md:max-w-[400px] md:gap-[10px] lg:max-w-none">
      <p className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
        {activity.tagline}
      </p>
      <p className="text-cream-4 font-sans text-[12px] leading-[16.8px] font-normal tracking-[-0.04em] lg:text-[14px] lg:leading-[19.6px]">
        {activity.description}
      </p>
    </div>
  </div>
);

const PairCard = ({
  activity,
  imageSrc,
  dim,
  mobileH,
}: {
  activity: ActivityDetail;
  imageSrc: string;
  dim: { w: number; h: number };
  mobileH: number;
}) => {
  // Tablet: bundle's tablet variant scales linearly with viewport (Framer pattern).
  // Use flex-basis (proportional widths within row) + locked aspect-ratio so cards
  // grow taller as the viewport widens between md and lg.
  const flexBasisClass = new Map<number, string>([
    [516, 'md:flex-[516]'],
    [645, 'md:flex-[645]'],
    [774, 'md:flex-[774]'],
  ]);

  // Tablet aspect ratios = CLIP aspect (clipW/clipH), live-measured from the bundle
  // at 1000px. NOTE: measure the CLIP, not the <img> — the parallax img layer is 105%
  // taller than the clip, so img-derived aspects make the clip 5% too tall and shift
  // the crop. lg overrides with the desktop dims.
  const aspectClass = new Map<string, string>([
    ['516x493', 'md:aspect-[1.206]'],
    ['516x513', 'md:aspect-[1.206]'],
    ['645x489', 'md:aspect-[1.521]'],
    ['645x518', 'md:aspect-[1.512]'],
    ['645x832', 'md:aspect-[0.847]'],
    ['645x852', 'md:aspect-[0.847]'],
    ['774x739', 'md:aspect-[1.193]'],
    ['774x758', 'md:aspect-[1.150]'],
  ]);

  const desktopHeightClass = new Map<number, string>([
    [489, 'lg:h-[489px]'],
    [493, 'lg:h-[493px]'],
    [513, 'lg:h-[513px]'],
    [518, 'lg:h-[518px]'],
    [739, 'lg:h-[739px]'],
    [758, 'lg:h-[758px]'],
    [832, 'lg:h-[832px]'],
    [852, 'lg:h-[852px]'],
  ]);

  const desktopWidthClass = new Map<number, string>([
    [516, 'lg:w-[516px]'],
    [645, 'lg:w-[645px]'],
    [774, 'lg:w-[774px]'],
  ]);

  const imageStyle: React.CSSProperties & { '--mh': string } = {
    '--mh': `${mobileH}px`,
  };

  return (
    <article
      className={`flex w-full flex-col gap-[14px] md:basis-0 md:gap-[30px] lg:flex-none lg:gap-[30px] ${flexBasisClass.get(dim.w) ?? 'md:flex-[645]'} ${desktopWidthClass.get(dim.w) ?? 'lg:w-[645px]'}`}
    >
      <div
        className={`relative h-[var(--mh)] w-full overflow-hidden md:h-auto lg:aspect-auto ${aspectClass.get(`${dim.w}x${dim.h}`) ?? 'md:aspect-[645/518]'} ${desktopHeightClass.get(dim.h) ?? 'lg:h-[544px]'}`}
        style={imageStyle}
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
};

const SoloCard = ({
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
}) => {
  // Tablet: bundle scales card width as fraction of row width. row=900 at vp 1000.
  // Use percentage widths so the image grows with viewport.
  const tabletWidthClass = new Map<number, string>([
    [1072, 'md:w-[80%]'],
    [938, 'md:w-[70%]'],
  ]);

  const aspectClass = new Map<string, string>([
    ['1072x732', 'md:aspect-[1.68]'],
    ['938x625', 'md:aspect-[1.765]'],
  ]);

  const desktopWidthClass = new Map<number, string>([
    [1072, 'lg:w-[1072px]'],
    [938, 'lg:w-[938px]'],
  ]);

  const desktopHeightClass = new Map<number, string>([
    [625, 'lg:h-[625px]'],
    [732, 'lg:h-[732px]'],
  ]);

  const imageStyle: React.CSSProperties & { '--mh': string } = {
    '--mh': `${mobileH}px`,
  };

  return (
    <article
      className={`flex w-full flex-col gap-[14px] md:gap-[30px] lg:gap-[30px] ${tabletWidthClass.get(w) ?? 'md:w-[80%]'} ${desktopWidthClass.get(w) ?? 'lg:w-[1072px]'} ${justify}`}
    >
      <div
        className={`relative h-[var(--mh)] w-full overflow-hidden md:h-auto lg:aspect-auto ${aspectClass.get(`${w}x${h}`) ?? 'md:aspect-[1072/732]'} ${desktopHeightClass.get(h) ?? 'lg:h-[656px]'}`}
        style={imageStyle}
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
};

const ActivitiesPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const content = getContent(locale);
  const t = await getTranslations('activitiesPage');
  const itineraries = getItineraryTeasers(locale);
  const isEn = locale === 'en';

  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1={t('line1')}
          titleLine2={t('line2')}
          italicLine={2}
          taglineWidth={450}
          taglineWidthPhone={250}
          taglineWidthTablet={350}
          tagline={t('tagline')}
          imageSrc="/photos/service/saint-gilles-croix-de-vie.webp"
          imageAlt={`${t('line1')} ${t('line2')}`}
        />

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          {/* Live the Parisian Way — stacked heading + tagline + yacht image (left-aligned, full-bleed left) */}
          <section className="bg-cream relative z-[2] flex w-full flex-col items-start gap-[40px] md:gap-[60px] lg:gap-[100px]">
            <div className="flex w-full flex-col items-start gap-[20px] px-[14px] md:px-[50px]">
              <div className="flex flex-col">
                <MotionH2 align="left">{t('heroLine1')}</MotionH2>
                <MotionH2 align="left" italic delay={0.2}>
                  {t('heroLine2')}
                </MotionH2>
              </div>
              <AnimatedFadeUp
                as="p"
                delay={0.24}
                className="text-ink w-full max-w-[340px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:w-[500px] md:max-w-none md:text-[14px] md:leading-[19.6px] lg:text-[16px] lg:leading-[22.4px]"
              >
                {t('heroDescription')}
              </AnimatedFadeUp>
            </div>
            <div className="relative h-[197px] w-[90%] max-w-full overflow-hidden md:aspect-[16/9] md:h-auto md:w-[80%] lg:aspect-auto lg:h-[648px] lg:w-[1152px]">
              {/* Bundle parallax: 680px image in the 648 clip (32px overflow, top-aligned),
                  translateY -100 -> +72 across the traversal (slope ~0.111). */}
              <ParallaxImage
                src="/photos/service/place-napoleon.webp"
                alt={`${t('heroLine1')} ${t('heroLine2')}`}
                fill
                sizes="(min-width: 1152px) 1152px, (min-width: 810px) 80vw, 351px"
                className="object-cover"
                containerStyle={{ filter: 'brightness(0.9)' }}
              />
            </div>
          </section>

          {/* Where Every Day is Designed for You — editorial row layouts (matches bundle 1:1) */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <header className="flex w-full flex-col">
              <MotionH2>{t('sectionLine1')}</MotionH2>
              <MotionH2 italic delay={0.2}>
                {t('sectionLine2')}
              </MotionH2>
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
                const layouts: (
                  | {
                      kind: 'pair';
                      left: { w: number; h: number; mh: number };
                      right: { w: number; h: number; mh: number };
                    }
                  | {
                      kind: 'solo';
                      w: number;
                      h: number;
                      mh: number;
                      align: 'left' | 'right' | 'center-shift';
                    }
                )[] = [
                  {
                    kind: 'pair',
                    left: { h: 518, mh: 245, w: 645 },
                    right: { h: 852, mh: 432, w: 645 },
                  },
                  { align: 'left', h: 732, kind: 'solo', mh: 219, w: 1072 },
                  {
                    kind: 'pair',
                    left: { h: 832, mh: 416, w: 645 },
                    right: { h: 489, mh: 229, w: 645 },
                  },
                  { align: 'right', h: 625, kind: 'solo', mh: 236, w: 938 },
                  {
                    kind: 'pair',
                    left: { h: 513, mh: 334, w: 516 },
                    right: { h: 758, mh: 305, w: 774 },
                  },
                  {
                    align: 'center-shift',
                    h: 625,
                    kind: 'solo',
                    mh: 219,
                    w: 938,
                  },
                  {
                    kind: 'pair',
                    left: { h: 739, mh: 288, w: 774 },
                    right: { h: 493, mh: 334, w: 516 },
                  },
                ];

                let i = 0;

                return layouts.map((layout, ri) => {
                  if (layout.kind === 'pair') {
                    const a1 = content.allActivityDetails[i];
                    const a2 = content.allActivityDetails[i + 1];
                    i += 2;

                    // a1 missing -> nothing left to render. a2 missing (odd trailing
                    // item) -> render a1 alone rather than dropping it.
                    if (!a1) {
                      return null;
                    }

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
                        <PairCard
                          activity={a1}
                          dim={layout.left}
                          imageSrc={a1.image}
                          mobileH={layout.left.mh}
                        />
                        {a2 && (
                          <PairCard
                            activity={a2}
                            dim={layout.right}
                            imageSrc={a2.image}
                            mobileH={layout.right.mh}
                          />
                        )}
                      </AnimatedFadeUp>
                    );
                  }

                  const a = content.allActivityDetails[i];
                  i += 1;

                  if (!a) {
                    return null;
                  }

                  // align: left -> margin-right auto; right -> margin-left auto; center-shift -> centered at tablet, offset at desktop
                  const alignment = {
                    'center-shift': 'md:mx-auto lg:ml-[201px]',
                    left: 'md:mr-auto',
                    right: 'md:ml-auto',
                  };

                  const justify = alignment[layout.align];

                  return (
                    <AnimatedFadeUp
                      key={`row-${ri}`}
                      margin="0px 0px 300px 0px"
                      className="mx-auto flex w-full max-w-[1340px]"
                    >
                      <SoloCard
                        activity={a}
                        w={layout.w}
                        h={layout.h}
                        imageSrc={a.image}
                        justify={justify}
                        mobileH={layout.mh}
                      />
                    </AnimatedFadeUp>
                  );
                });
              })()}
            </div>
          </section>

          {/* Standalone Vendée itinerary guides */}
          <section className="bg-cream relative z-[2] w-full px-[14px] md:px-[50px]">
            <div className="border-ink/15 mx-auto flex w-full max-w-[1340px] flex-col gap-[36px] border-t pt-[50px] md:pt-[80px]">
              <header className="flex max-w-[780px] flex-col gap-[12px]">
                <p className="text-ink/60 font-sans text-[12px] font-semibold tracking-[0.14em] uppercase">
                  {isEn
                    ? 'Vendée day-trip & stay guides'
                    : 'Guides d’itinéraires en Vendée'}
                </p>
                <h2 className="text-ink font-serif text-[32px] leading-[1.05] font-normal md:text-[48px]">
                  {isEn
                    ? 'Explore the coast, islands & Puy du Fou from La Garnache'
                    : 'Organisez vos escapades depuis Le Clos du Petit Saint Thomas'}
                </h2>
                <p className="text-ink/80 font-sans text-[14px] leading-[21px] tracking-[-0.02em] lg:text-[16px] lg:leading-[24px]">
                  {isEn
                    ? 'Located at 16 Grand Rue in La Garnache, Le Clos puts Atlantic beaches (20 min), Île de Noirmoutier and the Passage du Gois (30 min), Nantes (45 min) and Puy du Fou (1 hr) within effortless driving distance. Read our detailed local itineraries below.'
                    : 'Depuis le 16 Grand Rue à La Garnache, vous rayonnez facilement vers les plages de Saint-Jean-de-Monts (20 min), Saint-Gilles-Croix-de-Vie (25 min), l’île de Noirmoutier et le Passage du Gois (30 min), Nantes (45 min) et le Puy du Fou (1 h). Retrouvez nos guides complets ci-dessous.'}
                </p>
              </header>

              <div className="grid grid-cols-1 gap-[24px] md:grid-cols-2">
                {itineraries.map((guide) => (
                  <article
                    key={guide.slug}
                    className="border-ink/15 flex flex-col justify-between gap-[18px] border p-[24px] md:p-[32px]"
                  >
                    <div className="flex flex-col gap-[10px]">
                      <p className="text-ink/55 font-sans text-[11px] font-semibold tracking-[0.12em] uppercase">
                        {guide.distance}
                      </p>
                      <h3 className="text-ink font-serif text-[26px] leading-[1.1] font-normal md:text-[32px]">
                        {guide.title}
                      </h3>
                      <p className="text-ink/80 font-sans text-[14px] leading-[21px] tracking-[-0.02em]">
                        {guide.summary}
                      </p>
                    </div>
                    <Link
                      href={`/activities/${guide.slug}`}
                      className="text-ink inline-block w-fit font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[14px]"
                    >
                      <MxpSlideUnderline>
                        {isEn ? 'Read full itinerary' : 'Lire le guide complet'}
                      </MxpSlideUnderline>
                    </Link>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <ReserveCTA />
        </div>
      </main>
      <Footer />
    </>
  );
};

export default ActivitiesPage;
