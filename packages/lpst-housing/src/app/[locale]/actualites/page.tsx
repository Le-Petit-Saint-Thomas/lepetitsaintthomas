import { setRequestLocale } from 'next-intl/server';

import { Footer } from '@/components/footer';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { AnimatedImageReveal } from '@/components/motion/animated-image-reveal';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { Nav } from '@/components/nav';
import { ReserveCTA } from '@/components/reserve-cta';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { StructuredData } from '@/components/structured-data';
import { getHousingIntentPage } from '@/content/intent-pages';
import type { HousingIntentSlug } from '@/content/intent-pages';
import { getItineraryTeasers } from '@/content/itinerary-guides';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/seo';

const BASE = 'https://leclosdupetitsaintthomas.com';

const FEATURED_SLUG: HousingIntentSlug = 'sejour-gastronomique-vendee';

const HOUSE_GUIDE_SLUGS: readonly HousingIntentSlug[] = [
  'grand-gite-groupe-vendee',
  'gite-sauna-bain-nordique-vendee',
  'seminaire-privatisation-vendee',
  'gite-proche-noirmoutier-plages',
];

const ALL_GUIDE_SLUGS: readonly HousingIntentSlug[] = [
  FEATURED_SLUG,
  ...HOUSE_GUIDE_SLUGS,
];

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const isEn = locale === 'en';

  return pageMetadata({
    description: isEn
      ? 'News, house guides and Vendée itineraries from Le Clos du Petit Saint Thomas (4★ gîtes for 7 to 19 guests in La Garnache): gastronomic stays, Nordic bath & sauna, seminars, Noirmoutier and Atlantic beaches.'
      : 'Actualités, guides de séjour et itinéraires en Vendée du Clos du Petit Saint Thomas (gîtes 4★ de 7 à 19 personnes à La Garnache) : séjour gastronomique, sauna & bain nordique, séminaires, Noirmoutier et plages.',
    image: '/photos/housing/patio.jpg',
    locale,
    path: '/actualites',
    title: isEn
      ? 'News & Guides — Le Clos du Petit Saint Thomas'
      : 'Actualités & guides — Le Clos du Petit Saint Thomas',
  });
};

const ActualitesPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const isEn = locale === 'en';
  const prefix = locale === 'fr' ? '' : `/${locale}`;

  const featured = getHousingIntentPage(locale, FEATURED_SLUG);

  const houseGuides = HOUSE_GUIDE_SLUGS.map((slug) =>
    getHousingIntentPage(locale, slug)
  );

  const allHouseGuides = ALL_GUIDE_SLUGS.map((slug) =>
    getHousingIntentPage(locale, slug)
  );

  const itineraries = getItineraryTeasers(locale);

  const itemListElements = [
    ...allHouseGuides.map((guide, index) => ({
      '@type': 'ListItem',
      description: guide.metaDescription,
      name: `${guide.heroLine1} ${guide.heroLine2}`,
      position: index + 1,
      url: `${BASE}${prefix}${guide.path}`,
    })),
    ...itineraries.map((guide, index) => ({
      '@type': 'ListItem',
      description: guide.summary,
      name: guide.title,
      position: allHouseGuides.length + index + 1,
      url: `${BASE}${prefix}/activities/${guide.slug}`,
    })),
  ];

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    description: isEn
      ? 'Editorial stay guides and Vendée weekend itineraries from Le Clos du Petit Saint Thomas in La Garnache.'
      : 'Guides de séjour et itinéraires week-end en Vendée du Clos du Petit Saint Thomas à La Garnache.',
    inLanguage: isEn ? 'en-GB' : 'fr-FR',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: itemListElements,
    },
    name: isEn
      ? 'News & Guides — Le Clos du Petit Saint Thomas'
      : 'Actualités & guides — Le Clos du Petit Saint Thomas',
    url: `${BASE}${prefix}/actualites`,
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        item: `${BASE}${prefix}`,
        name: isEn ? 'Home' : 'Accueil',
        position: 1,
      },
      {
        '@type': 'ListItem',
        item: `${BASE}${prefix}/actualites`,
        name: isEn ? 'News & Guides' : 'Actualités',
        position: 2,
      },
    ],
  };

  const restaurantActualitesUrl = isEn
    ? 'https://lepetitsaintthomas.com/en/actualites'
    : 'https://lepetitsaintthomas.com/actualites';

  return (
    <>
      <StructuredData data={[collectionJsonLd, breadcrumbJsonLd]} />
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          eyebrow="La Garnache · Vendée"
          titleLine1={isEn ? 'News' : 'Actualités'}
          titleLine2="& guides"
          italicLine={2}
          titleVariant="stacked-center"
          taglineWidth={540}
          taglineWidthTablet={420}
          tagline={
            isEn
              ? 'House notes, stay ideas for 7 to 19 guests and weekend itineraries between the Marais Breton, Noirmoutier and the Atlantic coast.'
              : 'Carnet de la maison, idées de séjours de 7 à 19 personnes et itinéraires week-end entre Marais Breton, Noirmoutier et côte vendéenne.'
          }
          imageSrc="/photos/housing/patio.jpg"
          imageAlt={
            isEn
              ? '150 m² enclosed stone patio of Le Clos du Petit Saint Thomas in La Garnache'
              : 'Patio clos de 150 m² du Clos du Petit Saint Thomas à La Garnache en Vendée'
          }
          imageBrightness={0.78}
        />

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] md:gap-[120px] md:pt-[120px] lg:gap-[160px] lg:pt-[160px]">
          {/* Featured asymmetric story — Gastronomic Stay synergy */}
          <section className="bg-cream relative z-[2] w-full px-[14px] md:px-[50px]">
            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-center gap-[36px] md:grid-cols-[1fr_1.15fr] md:gap-[50px] lg:gap-[80px]">
              <Link
                href={featured.path}
                className="group block w-full overflow-hidden"
              >
                <AnimatedImageReveal className="relative aspect-[4/3] w-full overflow-hidden md:aspect-[5/6]">
                  <ParallaxImage
                    src={featured.heroImage}
                    alt={featured.heroAlt}
                    fill
                    sizes="(min-width: 1200px) 580px, (min-width: 810px) 45vw, 100vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                </AnimatedImageReveal>
              </Link>

              <AnimatedFadeUp
                className="flex flex-col items-start gap-[22px] md:gap-[28px]"
                delay={0.1}
              >
                <p className="text-cream-4 font-sans text-[12px] leading-[16px] font-semibold tracking-[0.06em] uppercase">
                  {featured.eyebrow}
                </p>
                <h2 className="text-ink font-serif text-[32px] leading-[1.08] font-normal tracking-[-0.01em] md:text-[42px] lg:text-[52px]">
                  <Link
                    href={featured.path}
                    className="transition-opacity hover:opacity-75"
                  >
                    {featured.heroLine1}{' '}
                    <span className="italic">{featured.heroLine2}</span>
                  </Link>
                </h2>
                <p className="text-ink/80 font-sans text-[14px] leading-[21px] font-normal tracking-[-0.03em] lg:text-[16px] lg:leading-[24px]">
                  {featured.directAnswer}
                </p>
                <div className="pt-[6px]">
                  <Link
                    href={featured.path}
                    className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
                  >
                    <MxpSlideUnderline>
                      {isEn ? 'Read the guide' : 'Lire le guide'}
                    </MxpSlideUnderline>
                  </Link>
                </div>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* Editorial stay guides — clean 2-column Bellevoire grid, zero boxed cards */}
          <section className="px-[14px] md:px-[50px]">
            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[36px] md:gap-[56px]">
              <header className="flex max-w-[740px] flex-col gap-[12px]">
                <p className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
                  {isEn ? 'House guides' : 'La maison & ses séjours'}
                </p>
                <MotionH2 align="left">
                  {isEn
                    ? 'Plan your stay at Le Clos'
                    : 'Préparer votre séjour au Clos'}
                </MotionH2>
              </header>

              <div className="grid grid-cols-1 gap-x-[40px] gap-y-[56px] md:grid-cols-2 lg:gap-x-[60px] lg:gap-y-[80px]">
                {houseGuides.map((guide) => (
                  <AnimatedFadeUp key={guide.path} className="h-full">
                    <article className="flex h-full flex-col items-start gap-[16px] md:gap-[20px]">
                      <Link
                        href={guide.path}
                        className="group relative aspect-[4/3] w-full overflow-hidden"
                      >
                        <ParallaxImage
                          src={guide.heroImage}
                          alt={guide.heroAlt}
                          fill
                          sizes="(min-width: 1200px) 640px, (min-width: 810px) 46vw, 100vw"
                          className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                        />
                      </Link>
                      <p className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                        {guide.eyebrow}
                      </p>
                      <h3 className="text-ink font-serif text-[26px] leading-[1.1] font-normal tracking-[-0.01em] md:text-[32px] lg:text-[36px]">
                        <Link
                          href={guide.path}
                          className="transition-opacity hover:opacity-75"
                        >
                          {guide.heroLine1}{' '}
                          <span className="italic">{guide.heroLine2}</span>
                        </Link>
                      </h3>
                      <p className="text-ink/80 font-sans text-[14px] leading-[20px] font-normal tracking-[-0.03em] lg:text-[15px] lg:leading-[22px]">
                        {guide.metaDescription}
                      </p>
                      <Link
                        href={guide.path}
                        className="text-ink mt-auto inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
                      >
                        <MxpSlideUnderline>
                          {isEn ? 'Read the guide' : 'Lire le guide'}
                        </MxpSlideUnderline>
                      </Link>
                    </article>
                  </AnimatedFadeUp>
                ))}
              </div>
            </div>
          </section>

          {/* Vendée weekend itineraries — Bellevoire hairline index on warm cream-2 band */}
          <section className="bg-cream-2 w-full px-[14px] py-[70px] md:px-[50px] md:py-[100px]">
            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[36px] md:gap-[50px]">
              <header className="flex max-w-[740px] flex-col gap-[14px]">
                <p className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
                  {isEn
                    ? 'Vendée weekend itineraries'
                    : 'Itinéraires week-end en Vendée'}
                </p>
                <MotionH2 align="left">
                  {isEn
                    ? 'From La Garnache to the coast'
                    : 'Depuis La Garnache vers la côte'}
                </MotionH2>
                <p className="text-ink/80 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {isEn
                    ? 'Four curated routes starting from 16 Grand Rue: Noirmoutier and the Passage du Gois (30 min), Atlantic beaches (20 min), Puy du Fou (1 hr), and the Marais Breton to Nantes (45 min).'
                    : 'Quatre itinéraires pensés depuis le 16 Grand Rue : île de Noirmoutier et Passage du Gois (30 min), plages de Saint-Jean-de-Monts (20 min), Puy du Fou (1 h) et Marais Breton vers Nantes (45 min).'}
                </p>
              </header>

              <div className="border-ink/15 divide-ink/15 divide-y border-t border-b">
                {itineraries.map((guide) => (
                  <article
                    key={guide.slug}
                    className="grid grid-cols-1 items-baseline gap-[12px] py-[26px] md:grid-cols-[5fr_5fr_auto] md:gap-[40px] md:py-[32px]"
                  >
                    <div className="flex flex-col gap-[6px]">
                      <p className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                        {guide.distance}
                      </p>
                      <h3 className="text-ink font-serif text-[26px] leading-[1.08] font-normal md:text-[32px]">
                        <Link
                          href={`/activities/${guide.slug}`}
                          className="transition-opacity hover:opacity-75"
                        >
                          {guide.title}
                        </Link>
                      </h3>
                    </div>
                    <p className="text-ink/80 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px]">
                      {guide.summary}
                    </p>
                    <Link
                      href={`/activities/${guide.slug}`}
                      className="text-ink inline-block w-fit shrink-0 font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
                    >
                      <MxpSlideUnderline>
                        {isEn ? 'Read itinerary' : 'Lire le guide'}
                      </MxpSlideUnderline>
                    </Link>
                  </article>
                ))}
              </div>

              <div className="flex flex-col items-start justify-between gap-[16px] pt-[12px] md:flex-row md:items-center">
                <p className="text-ink/80 font-sans text-[14px] leading-[20px] font-normal tracking-[-0.03em] lg:text-[15px]">
                  {isEn
                    ? 'Looking for our MICHELIN Guide-selected restaurant, wedding catering or gift boxes?'
                    : 'Vous cherchez nos guides sur la table du Guide Michelin, le traiteur mariage ou les coffrets cadeaux ?'}
                </p>
                <a
                  href={restaurantActualitesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-ink inline-block shrink-0 font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
                >
                  <MxpSlideUnderline>
                    {isEn
                      ? 'Le Petit Saint Thomas news'
                      : 'Actualités du Petit Saint Thomas'}
                  </MxpSlideUnderline>
                </a>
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

export default ActualitesPage;
