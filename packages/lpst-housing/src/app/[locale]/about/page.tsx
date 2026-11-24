import { getTranslations, setRequestLocale } from 'next-intl/server';
import Image from 'next/image';

import { Footer } from '@/components/footer';
import { GalleryMarquee } from '@/components/gallery-marquee';
import { StarMarkIcon } from '@/components/icons';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { AnimatedImageReveal } from '@/components/motion/animated-image-reveal';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { ScrollRotateCard } from '@/components/motion/scroll-rotate-card';
import { Nav } from '@/components/nav';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/seo';

const RestaurantHistoryLink = (chunks: React.ReactNode) => (
  <a
    href="https://lepetitsaintthomas.com"
    target="_blank"
    rel="noopener noreferrer"
    className="underline underline-offset-2 transition-opacity hover:opacity-70"
  >
    {chunks}
  </a>
);

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'aboutPage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/about',
    title: t('metaTitle'),
  });
};

const AboutPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('aboutPage');
  const tc = await getTranslations('common');

  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          eyebrow={t('eyebrow')}
          titleLine1={t('line1')}
          titleLine2={t('line2')}
          italicLine={2}
          tagline={t('tagline')}
          taglineWidthPhone={200}
          imageSrc="/photos/gallery/optimized/galerie.webp"
          imageAlt={t('brand')}
        />

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] pb-[74px] md:gap-[120px] md:pt-[120px] md:pb-[120px] lg:gap-[200px] lg:pt-[200px] lg:pb-[205px]">
          {/* Welcome to Bellevoire section */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] md:gap-[60px] lg:gap-[100px]">
            <div className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-0">
              {/* Same three-line lockup as the homepage AboutSection heading
                  (left / center / right-italic, centered on phone). These lines are
                  shorter than the homepage ones, so the block is wider (700/950 vs
                  600/800) to keep the line starts stepping left → right; at 600/800
                  the centered line 2 and right-aligned line 3 start at the same x. */}
              <div className="flex w-full max-w-full flex-col md:w-[700px] lg:w-[950px]">
                <MotionH2 align="left" phoneAlign="center">
                  {t('welcomeLine1')}
                </MotionH2>
                <MotionH2 align="center" phoneAlign="center" delay={0.2}>
                  {t('welcomeLine2')}
                </MotionH2>
                <MotionH2 align="right" phoneAlign="center" italic delay={0.4}>
                  {t('welcomeLine3')}
                </MotionH2>
              </div>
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
                  src="/photos/home/owners.jpg"
                  alt={t('ownersHeading')}
                  fill
                  sizes="(min-width: 1200px) 731px, (min-width: 810px) 398px, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedFadeUp
                className="flex flex-col gap-[14px] px-[14px] md:flex-[1_0_0%] md:gap-[30px] md:px-0 md:pr-[50px] md:pl-[30px] lg:pr-[50px] lg:pl-[50px]"
                delay={0.1}
                xFrom={-20}
              >
                <h3 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {t('ownersHeading')}
                </h3>
                <p className="text-ink font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">
                  {t('bodyP1')}
                </p>
                <div className="text-ink flex flex-col gap-[14px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  <p>{t('bodyP2')}</p>
                  <p>{t('bodyP3')}</p>
                </div>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* In the Spotlight — label + real partner-listing logos in their own brand
              colours (Madame Figaro wordmark, En Vendée two-tone, Go Challans full-colour).
              Each logo links to our listing on that site. */}
          <AnimatedFadeUp
            as="section"
            className="bg-cream relative z-[2] flex w-full flex-col items-center gap-[20px] px-[14px] md:gap-[30px] md:px-[50px]"
          >
            <p className="text-ink text-center font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]">
              {t('spotlight')}
            </p>
            <div className="flex w-full max-w-[1340px] flex-wrap items-center justify-center gap-x-[50px] gap-y-[24px]">
              {[
                {
                  height: 1228,
                  href: '/docs/parution-elle.pdf',
                  label: 'ELLE',
                  // Links to the ELLE print feature (PDF) rather than an external listing.
                  src: '/images/about/spotlight/elle.svg',
                  width: 3000,
                },
                {
                  height: 51,
                  href: 'https://adresses-incontournables.madame.lefigaro.fr/besoin-evasion/clos-du-petit-saint-thomas/',
                  label: 'Madame Figaro',
                  src: '/images/about/spotlight/madame-figaro.svg',
                  width: 200,
                },
                {
                  height: 545,
                  href: 'https://www.vendee-tourisme.com/locations-et-gites-en-vendee/le-clos-du-petit-saint-thomas-latelier-dartistes/la-garnache/hlopdl085v51ywk2',
                  label: 'En Vendée',
                  src: '/images/about/spotlight/en-vendee.png',
                  width: 790,
                },
                {
                  height: 64,
                  href: 'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-la-villa-arty/',
                  label: 'Go Challans Gois',
                  src: '/images/about/spotlight/go-challans-gois.svg',
                  width: 106,
                },
              ].map((logo) => (
                <a
                  key={logo.src}
                  href={logo.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={logo.label}
                  className="block transition-opacity hover:opacity-70"
                >
                  <Image
                    src={logo.src}
                    alt={logo.label}
                    width={logo.width}
                    height={logo.height}
                    unoptimized
                    className="h-[52px] w-auto md:h-[60px]"
                  />
                </a>
              ))}
            </div>
          </AnimatedFadeUp>

          {/* Our History section — full-bleed bg with centered card */}
          <section className="relative z-[2] flex h-[800px] w-full items-center justify-center overflow-hidden px-[14px] md:aspect-[1.157/1] md:h-auto md:px-[50px] lg:aspect-auto lg:h-[960px]">
            <div className="absolute inset-0 z-0">
              {/* Bundle parallax bg (slope 0.111), 105%-tall layer — same as Reserve. */}
              <ParallaxImage
                src="/photos/home/banner.jpg"
                alt={t('brand')}
                fill
                sizes="100vw"
                className="object-cover"
              />
              <div className="bg-ink/30 absolute inset-0" />
            </div>
            <ScrollRotateCard className="bg-cream text-ink relative z-[1] flex w-full max-w-full flex-col justify-center gap-[14px] p-[30px] md:h-[737px] md:gap-[30px] md:p-[50px] lg:h-[600px] lg:w-[950px]">
              <StarMarkIcon className="text-ink h-[32px] w-[40px] md:h-[40px] md:w-[50px]" />
              <h2 className="text-ink font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
                {t('historyHeading')}
              </h2>
              <div className="text-ink flex flex-col gap-[10px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:flex-row md:gap-[50px] lg:text-[16px] lg:leading-[22.4px]">
                <p className="flex-1">
                  {t.rich('historyP1', {
                    a: RestaurantHistoryLink,
                  })}
                </p>
                <p className="flex-1">{t('historyP2')}</p>
              </div>
              <p className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:w-[400px] lg:text-[16px] lg:leading-[22.4px]">
                {t('historyP3')}
              </p>
            </ScrollRotateCard>
          </section>

          {/* Step Into section */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[60px] overflow-hidden md:gap-[60px] lg:gap-[100px]">
            <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
              <MotionH2 staggerWords={false}>
                {t('stepIntoLead')} <span className="italic">{t('brand')}</span>
              </MotionH2>
              <AnimatedFadeUp
                className="text-ink text-center font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]"
                as="p"
                delay={0.2}
              >
                {t('stepIntoTagline')}
              </AnimatedFadeUp>
              <AnimatedFadeUp
                delay={0.3}
                className="text-[12px] leading-[12px] md:text-[12px] md:leading-[12px] lg:text-[16px] lg:leading-[16px]"
              >
                <Link
                  href="/gallery"
                  className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
                >
                  <MxpSlideUnderline>{tc('viewGallery')}</MxpSlideUnderline>
                </Link>
              </AnimatedFadeUp>
            </header>
            <GalleryMarquee
              images={[
                { alt: t('brand'), src: '/photos/housing/arty-gallery1.jpg' },
                {
                  alt: t('brand'),
                  src: '/photos/housing/artiste-gallery1.jpg',
                },
                { alt: t('brand'), src: '/photos/housing/patio.jpg' },
                { alt: t('brand'), src: '/photos/home/banner.jpg' },
                { alt: t('ownersHeading'), src: '/photos/home/owners.jpg' },
              ]}
            />
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default AboutPage;
