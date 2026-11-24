import { setRequestLocale, getTranslations } from 'next-intl/server';
import Image from 'next/image';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { ContactBanner } from '@/components/contact-banner';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { PhotoGallery } from '@/components/photo-gallery';
import { PressLogoStrip } from '@/components/press-logo-strip';
import type { PressLogo } from '@/components/press-logo-strip';
import { Section } from '@/components/section';
import { VideoHero } from '@/components/video-hero';
import { buildAlternates } from '@/config/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'about' });

  return {
    alternates: buildAlternates(locale, '/about'),
    description: t('metaDescription'),
    title: t('metaTitle'),
  };
};

// Outlets that have covered the restaurant (see /press). Real SVG logos where a
// public source exists; the rest are placeholder wordmarks to be swapped for the
// official assets.
const pressLogos: PressLogo[] = [
  {
    alt: 'Guide Michelin',
    h: 'h-6 md:h-7',
    href: 'https://guide.michelin.com/fr/fr/pays-de-la-loire/la-garnache/restaurant/le-petit-st-thomas',
    src: '/photos/press/michelin.svg',
  },
  {
    alt: 'Ouest-France',
    h: 'h-9 md:h-11',
    links: [
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/la-garnache-85710/la-clef-cest-sadapter-25-ans-apres-sa-reprise-le-petit-saint-thomas-a-la-garnache-a-toujours-de-lappetit-6382bb7a-4ee3-11f1-88ee-769cab556f2f',
        label:
          '« La clef, c’est s’adapter » : 25 ans après sa reprise, le Petit Saint Thomas a toujours de l’appétit',
      },
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/la-garnache-85710/la-garnache-le-petit-saint-thomas-rouvre-en-mode-dynamique-6854493',
        label: 'Le Petit Saint Thomas rouvre en mode dynamique',
      },
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/challans-85300/depuis-10-ans-le-petit-saint-thomas-souvre-aux-ecoliers-1188528',
        label: 'Depuis 10 ans, le Petit Saint Thomas s’ouvre aux écoliers',
      },
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/challans-85300/le-menu-du-gout-du-petit-saint-thomas-5322253',
        label: 'Le menu du goût du Petit Saint Thomas',
      },
    ],
    src: '/photos/press/ouest-france.svg',
  },
  {
    alt: 'RTL',
    h: 'h-7 md:h-9',
    href: 'https://www.rtl.fr/programmes/rtl-vous-regale/7900176382-noirmoutier-et-la-cote-vendeenne-gache-brioche-prefou-un-territoire-pour-les-gourmands',
    src: '/photos/press/rtl.svg',
  },
  {
    alt: 'France Bleu',
    h: 'h-9 md:h-11',
    href: 'https://www.francebleu.fr/emissions/la-vie-en-bleu-l-invite-e-cuisine/loire-ocean/l-invite-e-cuisine-restauration-5',
    src: '/photos/press/france-bleu.svg',
  },
  {
    alt: 'Sud Radio',
    h: 'h-10 md:h-12',
    href: 'https://www.youtube.com/watch?v=95-_mlLPZwk',
    src: '/photos/press/sud-radio.svg',
  },
  {
    alt: 'M6',
    h: 'h-8 md:h-10',
    href: 'https://actu.m6.fr/divertissement/le-combat-des-regions-semaine-4-j5-resume-et-replay-de-lemission-du-5-aout-2022',
    src: '/photos/press/m6.svg',
  },
  {
    alt: 'France 3',
    h: 'h-6 md:h-7',
    href: 'https://www.youtube.com/watch?v=rlyS9xnfyw0',
    src: '/photos/press/france-3.svg',
  },
  {
    alt: 'France 5',
    h: 'h-6 md:h-7',
    href: 'https://www.youtube.com/watch?v=SDSp57qXPZA',
    src: '/photos/press/france-5.svg',
  },
  {
    alt: 'Le Petit Futé',
    h: 'h-9 md:h-11',
    href: 'https://www.petitfute.com/v28776-la-garnache-85710/c1165-restaurants/c4-cuisine-francaise/272621-le-petit-saint-thomas.html',
    src: '/photos/press/petit-fute.png',
  },
  {
    alt: 'Gilles Pudlowski',
    h: 'h-8 md:h-9',
    href: 'https://www.gillespudlowski.com/31775/restaurants/vendee-le-wonderboy-de-la-garnache',
    src: '/photos/press/pudlowski.png',
  },
  {
    alt: 'Le Courrier Vendéen',
    h: 'h-8 md:h-9',
    links: [
      {
        href: 'https://actu.fr/pays-de-la-loire/la-garnache_85096/qui-est-david-bourmaud-le-representant-de-la-vendee-dans-le-combat-des-regions-sur-m6_52804543.html',
        label:
          'Qui est David Bourmaud, le représentant de la Vendée dans le combat des régions sur M6',
      },
      {
        href: 'https://actu.fr/societe/vendee-des-repas-de-fetes-concotes-par-des-cuisiniers-en-direct-sur-internet-en-decembre_37723350.html',
        label:
          'Des repas de fêtes concoctés par des cuisiniers en direct sur internet',
      },
    ],
    src: '/photos/press/courrier-vendeen.png',
  },
  {
    alt: 'TV Vendée',
    h: 'h-8 md:h-9',
    href: 'https://www.dailymotion.com/video/xugruo',
    src: '/photos/press/tv-vendee.png',
  },
  {
    alt: 'Nov FM',
    h: 'h-9 md:h-11',
    href: 'https://novmaradio.fr/podcasts/les-reportages-138/le-petit-saint-thomas-fete-ses-25-ans-781',
    src: '/photos/press/nov-fm.png',
  },
];

const AboutPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('about');
  const tc = await getTranslations('common');

  const galleryImages = [
    { alt: t('gallery.alt1'), src: '/photos/about/gallery-1.jpg' },
    { alt: t('gallery.alt2'), src: '/photos/about/gallery-2.jpg' },
    { alt: t('gallery.alt3'), src: '/photos/about/gallery-3.jpg' },
    { alt: t('gallery.alt4'), src: '/photos/about/gallery-4.jpg' },
    { alt: t('gallery.alt5'), src: '/photos/about/gallery-5.jpg' },
    { alt: t('gallery.alt6'), src: '/photos/about/gallery-6.jpg' },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('metaTitle'), path: '/about' }]}
      />
      <VideoHero
        eyebrow={t('hero.eyebrow')}
        title={t('hero.title')}
        webmSrc="/videos/pst-teaser.webm"
        mp4Src="/videos/pst-teaser.mp4"
        poster="/videos/pst-teaser-poster.jpg"
        href="https://vimeo.com/889809418"
        linkLabel={tc('watchVideo')}
      />

      {/* Magali & David */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
            <ParallaxImage
              src="/photos/about/david-magali.jpg"
              alt={t('founders.imageAlt')}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">{t('founders.title')}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {t('founders.bio')}
            </AnimatedFadeUp>
            <AnimatedFadeUp>
              <Image
                src="/photos/about/asso-maitre-restaurateur.png"
                alt={t('founders.associationAlt')}
                width={470}
                height={151}
                className="h-auto w-48"
              />
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Engagements */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <ParallaxImage
              src="/photos/about/catering.jpg"
              alt={t('commitments.imageAlt')}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">{t('commitments.title')}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-primary text-[15px] font-medium"
            >
              {t('commitments.leadLabel')}
              <br />
              <span className="text-foreground">
                {t('commitments.leadValue')}
              </span>
            </AnimatedFadeUp>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {t('commitments.p1')}
            </AnimatedFadeUp>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {t('commitments.p2')}
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* À la une — press logos */}
      <Section tinted>
        <div className="flex flex-col items-center gap-10">
          <MotionH2>{t('press.title')}</MotionH2>
          <AnimatedFadeUp className="w-full">
            <PressLogoStrip logos={pressLogos} />
          </AnimatedFadeUp>
        </div>
      </Section>

      {/* Gallery */}
      <PhotoGallery images={galleryImages} />

      {/* Contact */}
      <ContactBanner
        image="/photos/about/footer.jpg"
        alt={t('contact.alt')}
        cta={{
          href: 'mailto:contact@lepetitsaintthomas.com',
          label: tc('contactUs'),
        }}
      />
    </>
  );
};

export default AboutPage;
