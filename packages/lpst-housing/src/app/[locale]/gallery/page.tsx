import { getTranslations, setRequestLocale } from 'next-intl/server';

import { Footer } from '@/components/footer';
import { GalleryGrid } from '@/components/gallery-grid';
import { GalleryNav } from '@/components/gallery-nav';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { BlurWords } from '@/components/motion/blur-words';
import { Nav } from '@/components/nav';
import { ReserveCTA } from '@/components/reserve-cta';
import { getContent } from '@/content';
import { pageMetadata } from '@/lib/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'galleryPage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/gallery',
    title: t('metaTitle'),
  });
};

const GalleryPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const content = getContent(locale);
  const t = await getTranslations('galleryPage');

  // Group rooms by their main axis (Villa Arty / Atelier d'Artistes / Le Clos),
  // preserving the content order — drives both the desktop and mobile anchor nav.
  const navGroups: {
    axis: string;
    rooms: { label: string; anchor: string }[];
  }[] = [];

  for (const room of content.galleryByHousing) {
    let group = navGroups.find((g) => g.axis === room.axis);

    if (!group) {
      group = { axis: room.axis, rooms: [] };
      navGroups.push(group);
    }

    group.rooms.push({ anchor: room.anchor, label: room.label });
  }

  return (
    <>
      <Nav />
      <main className="bg-cream relative w-full pt-[120px] md:pt-[200px]">
        {/* Hero strip — cream, no photo. */}
        <section className="bg-cream relative z-[2] flex w-full flex-col gap-[36px] overflow-hidden px-[14px] pb-[70px] md:gap-[48px] md:px-[50px] md:pb-0">
          <header className="relative z-[1] flex w-full max-w-[1340px] flex-col gap-[14px] md:gap-[30px]">
            <BlurWords
              as="h1"
              text={`${t('line1')} ${t('line2')}`}
              italicFrom={2}
              delay={0.2}
              className="text-ink font-serif text-[64px] leading-[57.6px] font-normal md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]"
            />
            <AnimatedFadeUp
              as="p"
              delay={0.3}
              className="text-ink max-w-[700px] font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
            >
              {t('tagline')}
            </AnimatedFadeUp>
          </header>
        </section>

        {/* Rooms grouped by housing — persistent sticky menu + reveal on scroll */}
        <div className="bg-cream relative z-[2] pb-[60px] md:mt-[120px] md:flex md:gap-x-[50px] md:px-[50px] md:pb-[120px] lg:mt-[200px] lg:gap-x-[100px] lg:pb-[206px]">
          <GalleryNav groups={navGroups} />
          <div className="flex min-w-0 flex-1 flex-col gap-[14px] px-[14px] md:gap-[20px] md:px-0 lg:gap-[50px]">
            {content.galleryByHousing.map((room) => (
              <GalleryGrid
                key={room.slug}
                anchor={room.anchor}
                label={room.label}
                images={room.images}
              />
            ))}
          </div>
        </div>

        <ReserveCTA />
      </main>
      <Footer />
    </>
  );
};

export default GalleryPage;
