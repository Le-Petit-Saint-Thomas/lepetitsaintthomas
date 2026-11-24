import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { ContactBanner } from '@/components/contact-banner';
import { FeatureRow } from '@/components/home/feature-row';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { PhotoGallery } from '@/components/photo-gallery';
import { Reviews } from '@/components/reviews';
import type { Review } from '@/components/reviews';
import { Section } from '@/components/section';
import { buildAlternates } from '@/config/seo';
import { Link } from '@/i18n/navigation';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'catering' });

  return {
    alternates: buildAlternates(locale, '/catering'),
    description: t('meta.description'),
    title: t('meta.title'),
  };
};

const primaryBtn =
  'inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary';

const CateringPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('catering');
  const tc = await getTranslations('common');

  const galleryImages = [
    { alt: t('gallery.alt1'), src: '/photos/catering/gallery-1.jpg' },
    { alt: t('gallery.alt2'), src: '/photos/catering/gallery-2.jpg' },
    { alt: t('gallery.alt3'), src: '/photos/catering/gallery-3.jpg' },
    { alt: t('gallery.alt4'), src: '/photos/catering/gallery-4.jpg' },
    { alt: t('gallery.alt5'), src: '/photos/catering/gallery-5.jpg' },
    { alt: t('gallery.alt6'), src: '/photos/catering/gallery-6.jpg' },
  ];

  const reviews: Review[] = [
    { content: t('reviews.r1'), user: 'Clothilde & Denis' },
    {
      content: t('reviews.r2'),
      user: 'Gwendoline Rondeau, wedding planneur agence So’Happy Events',
    },
    { content: t('reviews.r3'), user: 'Aurore & Yohann' },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('meta.title'), path: '/catering' }]}
      />
      <InnerPageHero
        eyebrow={t('hero.eyebrow')}
        title={t('hero.title')}
        image="/photos/catering/mariage-bougeard-471.jpg"
        alt={t('hero.alt')}
      />

      <FeatureRow
        tinted
        title={t('wedding.title')}
        image={{
          alt: t('wedding.alt'),
          height: 466,
          src: '/photos/catering/champagne.jpg',
          width: 491,
        }}
        paragraphs={[t('wedding.p1')]}
        ctas={[
          {
            href: '/booking?type=catering',
            label: t('wedding.cta'),
            primary: true,
          },
        ]}
      />

      <FeatureRow
        reverse
        title={t('private.title')}
        image={{
          alt: t('private.alt'),
          height: 466,
          src: '/photos/catering/wedding-table.jpg',
          width: 491,
        }}
        paragraphs={[t('private.p1')]}
        ctas={[
          {
            href: '/booking?type=catering',
            label: t('private.cta'),
            primary: true,
          },
        ]}
      />

      <FeatureRow
        tinted
        title={t('business.title')}
        image={{
          alt: t('business.alt'),
          height: 466,
          src: '/photos/catering/appetizer.png',
          width: 491,
        }}
        paragraphs={[t('business.p1')]}
        ctas={[
          {
            href: '/booking?type=catering',
            label: t('business.cta'),
            primary: true,
          },
        ]}
      />

      {/* À emporter — bespoke (phone/mail inline) */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <ParallaxImage
              src="/photos/catering/dish.jpg"
              alt={t('takeaway.alt')}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover object-[43%_center]"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">{t('takeaway.title')}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {t('takeaway.p1')}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="font-barlow text-foreground/80 text-[15px] leading-relaxed font-light">
              <span className="text-primary font-medium">
                {t('takeaway.onlyBooking')}
              </span>
              <br />
              {t('takeaway.byPhone')}{' '}
              <a
                href="tel:+33251490599"
                className="text-foreground hover:text-primary font-medium"
              >
                02 51 49 05 99
              </a>{' '}
              {t('takeaway.byMail')}{' '}
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className="text-foreground hover:text-primary font-medium"
              >
                reservationssaintthomas@gmail.com
              </a>
            </AnimatedFadeUp>
            <AnimatedFadeUp>
              <Link href="/takeaway" className={primaryBtn}>
                {t('takeaway.cta')}
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      <Reviews reviews={reviews} />
      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/catering/footer.jpg"
        alt={t('contact.alt')}
        cta={{
          href: 'mailto:contact@lepetitsaintthomas.com',
          label: tc('contactUs'),
        }}
      />
    </>
  );
};

export default CateringPage;
