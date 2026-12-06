import { getTranslations, setRequestLocale } from 'next-intl/server';

import { BookingRatesSummary } from '@/components/booking-rates-summary';
import { BookingWidget } from '@/components/booking/booking-widget';
import { FAQSection } from '@/components/faq-section';
import { Footer } from '@/components/footer';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { BlurWords } from '@/components/motion/blur-words';
import { Nav } from '@/components/nav';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { StructuredData } from '@/components/structured-data';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/seo';
import { bookingOffersJsonLd } from '@/lib/structured-data';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'bookPage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/book',
    title: t('metaTitle'),
  });
};

const SidebarCard = ({
  heading,
  body,
  ctaLabel,
  ctaHref,
}: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
}) => (
  <div className="flex flex-col gap-[14px] md:gap-[20px]">
    <div className="flex flex-col gap-[10px]">
      <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
        {heading}
      </h4>
      <p className="text-cream-4 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:max-w-[420px] lg:text-[16px] lg:leading-[22.4px]">
        {body}
      </p>
    </div>
    <Link
      href={ctaHref}
      className="text-ink inline-block w-fit font-sans text-[12px] leading-[13px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
    >
      <MxpSlideUnderline>{ctaLabel}</MxpSlideUnderline>
    </Link>
  </div>
);

const BookPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'bookPage' });
  const tc = await getTranslations({ locale, namespace: 'common' });

  return (
    <>
      <StructuredData data={bookingOffersJsonLd(locale)} />
      <Nav />
      <main className="bg-cream relative w-full pt-[120px] pb-[70px] md:pt-[200px] md:pb-[120px] lg:pb-[200px]">
        <div className="flex w-full flex-col gap-[70px] md:gap-[120px] lg:gap-[200px]">
          {/* Heading + form section */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <header className="relative mx-auto flex w-full max-w-[1340px] flex-col gap-[14px] md:gap-[30px] lg:gap-[30px]">
              <BlurWords
                as="h1"
                text={t('heading')}
                italicFrom={2}
                delay={0.2}
                className="text-ink font-serif text-[64px] leading-[57.6px] font-normal md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]"
              />

              <AnimatedFadeUp
                as="p"
                delay={0.3}
                className="text-ink max-w-[350px] font-serif text-[24px] leading-[24px] font-normal md:max-w-[500px] md:text-[32px] md:leading-[32px] lg:max-w-[650px] lg:text-[40px] lg:leading-[40px]"
              >
                {t('intro')}
              </AnimatedFadeUp>
            </header>

            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-y-[40px] md:flex-row md:items-start md:gap-x-[50px] md:gap-y-[60px] lg:gap-x-0">
              <AnimatedFadeUp
                as="aside"
                delay={0.05}
                className="flex w-full flex-col gap-[50px] md:flex-1 lg:w-[670px] lg:flex-none lg:shrink-0 lg:pr-[50px]"
              >
                <SidebarCard
                  heading={t('synergyHeading')}
                  body={t('synergyBody')}
                  ctaLabel={t('synergyCta')}
                  ctaHref="/sejour-gastronomique-vendee"
                />
                <SidebarCard
                  heading={t('servicesHeading')}
                  body={t('servicesBody')}
                  ctaLabel={tc('viewAllServices')}
                  ctaHref="/services"
                />
                <SidebarCard
                  heading={t('activitiesHeading')}
                  body={t('activitiesBody')}
                  ctaLabel={tc('viewAllActivities')}
                  ctaHref="/activities"
                />
              </AnimatedFadeUp>

              <AnimatedFadeUp
                delay={0.18}
                className="w-full md:flex-[1.5_1_0%] lg:w-[670px] lg:flex-none lg:shrink-0"
              >
                <BookingWidget />
              </AnimatedFadeUp>
            </div>
          </section>

          <BookingRatesSummary locale={locale} />

          <FAQSection />
        </div>
      </main>
      <Footer />
    </>
  );
};

export default BookPage;
