import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { ContactBanner } from '@/components/contact-banner';
import { InnerPageHero } from '@/components/inner-page-hero';
import { JsonLd } from '@/components/json-ld';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { Eyebrow, Section } from '@/components/section';
import { buildAlternates, localizedUrl } from '@/config/seo';
import { getRestaurantIntentPage } from '@/content/intent-pages';
import type { RestaurantIntentSlug } from '@/content/intent-pages';
import { Link } from '@/i18n/navigation';
import { restaurantSchema } from '@/lib/structured-data';

const FEATURED_SLUG: RestaurantIntentSlug = 'sejour-gastronomique-vendee';

const EDITORIAL_SLUGS: readonly RestaurantIntentSlug[] = [
  'restaurant-gastronomique-challans',
  'traiteur-mariage-vendee',
  'bon-cadeau-restaurant-vendee',
  'restaurant-gastronomique-noirmoutier-nantes',
];

const ALL_SLUGS: readonly RestaurantIntentSlug[] = [
  FEATURED_SLUG,
  ...EDITORIAL_SLUGS,
];

const primaryBtn =
  'inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary';

const outlineBtn =
  'inline-flex items-center justify-center border border-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary transition-colors duration-300 hover:bg-primary hover:text-white';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const isEn = locale === 'en';

  return {
    alternates: buildAlternates(locale, '/actualites'),
    description: isEn
      ? 'Editorial guides from Le Petit Saint Thomas in La Garnache (Vendée): gastronomic stay with Le Clos, Michelin dining near Challans, wedding catering, gift boxes and stops between Nantes and Noirmoutier.'
      : 'Actualités et guides du Petit Saint Thomas à La Garnache (Vendée) : séjour gastronomique avec Le Clos, table sélectionnée au Guide Michelin près de Challans, traiteur mariage, bons cadeaux et escale entre Nantes et Noirmoutier.',
    title: isEn
      ? 'News & Guides — Dining & Vendée'
      : 'Actualités & guides — La table en Vendée',
  };
};

const ActualitesPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const isEn = locale === 'en';

  const featured = getRestaurantIntentPage(locale, FEATURED_SLUG);

  const editorialGuides = EDITORIAL_SLUGS.map((slug) =>
    getRestaurantIntentPage(locale, slug)
  );

  const allGuides = ALL_SLUGS.map((slug) =>
    getRestaurantIntentPage(locale, slug)
  );

  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    description: isEn
      ? 'Editorial guides and news from Le Petit Saint Thomas, MICHELIN Guide-selected & Maître Restaurateur restaurant in La Garnache, Vendée.'
      : 'Actualités et guides pratiques du Petit Saint Thomas, restaurant sélectionné au Guide Michelin et Maître Restaurateur à La Garnache en Vendée.',
    inLanguage: isEn ? 'en-GB' : 'fr-FR',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: allGuides.map((guide, index) => ({
        '@type': 'ListItem',
        description: guide.metaDescription,
        name: guide.title,
        position: index + 1,
        url: localizedUrl(locale, guide.path),
      })),
    },
    name: isEn
      ? 'News & Guides — Le Petit Saint Thomas'
      : 'Actualités & guides — Le Petit Saint Thomas',
    url: localizedUrl(locale, '/actualites'),
  };

  const sisterActualitesUrl = isEn
    ? 'https://leclosdupetitsaintthomas.com/en/actualites'
    : 'https://leclosdupetitsaintthomas.com/actualites';

  return (
    <>
      <JsonLd data={[restaurantSchema(locale), collectionSchema]} />
      <Breadcrumbs
        locale={locale}
        items={[
          {
            name: isEn ? 'News & Guides' : 'Actualités',
            path: '/actualites',
          },
        ]}
      />

      <InnerPageHero
        eyebrow="La Garnache · Vendée"
        title={isEn ? 'News & Guides' : 'Actualités & guides'}
        image="/photos/restaurant/carousel-veranda.jpg"
        alt={
          isEn
            ? 'Sunlit veranda of Le Petit Saint Thomas restaurant in La Garnache, Vendée'
            : 'Véranda lumineuse du restaurant Le Petit Saint Thomas à La Garnache en Vendée'
        }
      />

      {/* Featured editorial piece: Restaurant + 4★ Stay synergy */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-[4/3] w-full overflow-hidden">
            <ParallaxImage
              src={featured.heroImage}
              alt={featured.heroAlt}
              fill
              sizes="(max-width: 1024px) 95vw, 46vw"
              className="object-cover"
            />
          </AnimatedFadeUp>

          <div className="flex flex-col items-start gap-5">
            <Eyebrow>{featured.eyebrow}</Eyebrow>
            <MotionH2 align="left">{featured.title}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {featured.directAnswer}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="pt-2">
              <Link href={featured.path} className={primaryBtn}>
                {isEn ? 'Read the guide' : 'Lire le guide'}
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Editorial journal grid — Pause Graphique layout, zero boxed cards */}
      <Section tinted>
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col items-center gap-3 text-center">
            <Eyebrow>
              {isEn ? 'Carnet de la maison' : 'Carnet de la maison'}
            </Eyebrow>
            <MotionH2>
              {isEn
                ? 'Dining, catering & Vendée essentials'
                : 'Autour de la table & en Vendée'}
            </MotionH2>
          </div>

          <div className="mt-12 grid gap-x-12 gap-y-16 md:grid-cols-2">
            {editorialGuides.map((guide) => (
              <AnimatedFadeUp key={guide.path} className="h-full">
                <article className="flex h-full flex-col items-start gap-4">
                  <Link
                    href={guide.path}
                    className="group relative aspect-[4/3] w-full overflow-hidden"
                  >
                    <ParallaxImage
                      src={guide.heroImage}
                      alt={guide.heroAlt}
                      fill
                      sizes="(max-width: 768px) 95vw, 44vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </Link>
                  <Eyebrow>{guide.eyebrow}</Eyebrow>
                  <h3 className="text-foreground font-serif text-2xl leading-snug italic md:text-3xl">
                    <Link
                      href={guide.path}
                      className="hover:text-primary transition-colors"
                    >
                      {guide.title}
                    </Link>
                  </h3>
                  <p className="font-barlow text-foreground/75 text-[15px] leading-relaxed font-light">
                    {guide.metaDescription}
                  </p>
                  <Link
                    href={guide.path}
                    className="font-barlow text-primary border-primary/40 hover:border-primary mt-auto border-b pb-1 text-xs font-semibold tracking-[0.18em] uppercase transition-colors"
                  >
                    {isEn ? 'Read the guide' : 'Lire le guide'}
                  </Link>
                </article>
              </AnimatedFadeUp>
            ))}
          </div>
        </div>
      </Section>

      {/* Editorial bridge to Le Clos du Petit Saint Thomas */}
      <Section>
        <div className="border-border/80 mx-auto flex max-w-4xl flex-col items-start justify-between gap-6 border-t border-b py-10 md:flex-row md:items-center">
          <div className="flex max-w-xl flex-col gap-2">
            <Eyebrow>
              {isEn
                ? 'Le Clos du Petit Saint Thomas · 4★ Heritage Stays'
                : 'Le Clos du Petit Saint Thomas · Gîtes 4★'}
            </Eyebrow>
            <h2 className="text-foreground font-serif text-2xl leading-snug italic md:text-3xl">
              {isEn
                ? 'Weekend itineraries, Noirmoutier & group stays in Vendée'
                : 'Itinéraires week-end, Noirmoutier & séjours en groupe'}
            </h2>
            <p className="font-barlow text-foreground/75 text-[15px] leading-relaxed font-light">
              {isEn
                ? 'Explore our sister house guides for 7 to 19 guests, Nordic bath & sauna retreats, and Vendée coast itineraries from La Garnache.'
                : 'Retrouvez sur le site du Clos nos guides de séjours de 7 à 19 personnes, détente au bain nordique et itinéraires vers Noirmoutier, les plages et le Puy du Fou.'}
            </p>
          </div>
          <a
            href={sisterActualitesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${outlineBtn} shrink-0`}
          >
            {isEn ? 'Explore Le Clos guides' : 'Découvrir les guides du Clos'}
          </a>
        </div>
      </Section>

      <ContactBanner
        image="/photos/restaurant/footer.jpg"
        alt={
          isEn
            ? 'Le Petit Saint Thomas dining room in La Garnache, Vendée'
            : 'Salle du restaurant Le Petit Saint Thomas à La Garnache en Vendée'
        }
        heading={
          isEn
            ? 'Reserve your table at Le Petit Saint Thomas'
            : 'Réserver votre table au Petit Saint Thomas'
        }
        cta={{
          href: '/booking',
          label: isEn ? 'Book a table' : 'Réserver une table',
        }}
      />
    </>
  );
};

export default ActualitesPage;
