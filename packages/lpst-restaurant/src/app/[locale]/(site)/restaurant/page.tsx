import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { ContactBanner } from '@/components/contact-banner';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { PhotoGallery } from '@/components/photo-gallery';
import { Reviews } from '@/components/reviews';
import type { Review } from '@/components/reviews';
import { Section } from '@/components/section';
import { Carousel } from '@/components/slide-carousel';
import { buildAlternates } from '@/config/seo';
import { Link } from '@/i18n/navigation';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'restaurant' });

  return {
    alternates: buildAlternates(locale, '/restaurant'),
    description: t('meta.description'),
    title: t('meta.title'),
  };
};

const primaryBtn =
  'inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary';

const RestaurantPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('restaurant');
  const tc = await getTranslations('common');

  const rooms = [
    { src: '/photos/restaurant/carousel-room.jpg', title: t('rooms.room') },
    {
      src: '/photos/restaurant/carousel-veranda.jpg',
      title: t('rooms.veranda'),
    },
    {
      src: '/photos/restaurant/carousel-terrace.jpg',
      title: t('rooms.terrace'),
    },
  ];

  const galleryImages = [
    { alt: t('gallery.room'), src: '/photos/restaurant/gallery-1.jpg' },
    { alt: t('gallery.dessert'), src: '/photos/restaurant/gallery-2.jpg' },
    { alt: t('gallery.wine'), src: '/photos/restaurant/gallery-3.jpg' },
    { alt: t('gallery.dish'), src: '/photos/restaurant/gallery-4.jpg' },
    { alt: t('gallery.spirits'), src: '/photos/restaurant/gallery-5.jpg' },
    { alt: t('gallery.asparagus'), src: '/photos/restaurant/gallery-6.jpg' },
  ];

  const reviews: Review[] = [
    { content: t('reviews.review1'), user: 'S. Guenot' },
    { content: t('reviews.review2'), user: 'A. Hivert' },
    { content: t('reviews.review3'), user: 'C. Gibier' },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('meta.title'), path: '/restaurant' }]}
      />
      <InnerPageHero
        eyebrow={t('hero.eyebrow')}
        title={t('hero.title')}
        image="/photos/restaurant/banner.jpg"
        alt={t('hero.alt')}
      />

      {/* Carousel + privatiser */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="w-full">
            <Carousel items={rooms} aspect="aspect-[3/2]" />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">{t('privatise.title')}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {t('privatise.paragraph')}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="flex flex-wrap gap-3">
              <Link href="/booking?type=restaurant" className={primaryBtn}>
                {t('privatise.book')}
              </Link>
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className={primaryBtn}
              >
                {t('privatise.request')}
              </a>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Notre carte */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
            <ParallaxImage
              src="/photos/restaurant/dish.jpg"
              alt={t('gallery.dish')}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">{t('menu.title')}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
            >
              {t('menu.paragraph')}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="flex flex-wrap gap-3">
              <Link href="/menu" className={primaryBtn}>
                {tc('viewMenu')}
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Bons cadeaux + à emporter */}
      <Section>
        <div className="grid gap-12 md:grid-cols-2">
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <h2 className="font-serif text-3xl italic md:text-4xl">
              {t('gift.title')}
            </h2>
            <p className="font-barlow text-foreground/80 text-[15px] leading-relaxed font-light">
              {t('gift.paragraph')}
            </p>
            <Link href="/offer" className={primaryBtn}>
              {tc('offerExperience')}
            </Link>
          </AnimatedFadeUp>
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <h2 className="font-serif text-3xl italic md:text-4xl">
              {t('takeaway.title')}
            </h2>
            <p className="font-barlow text-foreground/80 text-[15px] leading-relaxed font-light">
              {t('takeaway.paragraph')}
            </p>
            <Link href="/takeaway" className={primaryBtn}>
              {t('takeaway.cta')}
            </Link>
          </AnimatedFadeUp>
        </div>
      </Section>

      <Reviews reviews={reviews} />
      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/restaurant/footer.jpg"
        alt={t('contact.alt')}
        cta={{ href: '/booking?type=restaurant', label: t('contact.cta') }}
      />
    </>
  );
};

export default RestaurantPage;
