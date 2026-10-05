import { getTranslations } from 'next-intl/server';
import Image from 'next/image';

import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { AnimatedImageReveal } from '@/components/motion/animated-image-reveal';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

const GRID_IMAGES = [
  '/photos/privatisation/meeting.jpg',
  '/photos/privatisation/table.jpg',
  '/photos/privatisation/appetizer.jpg',
  '/photos/privatisation/working.jpg',
];

// Private-hire / privatisation block. Lives as a section of the Services page
// (`/services#privatisation`) rather than its own route. Heading is an <h2> so
// the page keeps a single <h1> (the Services hero); sub-headings are <h3>.
export const PrivatisationSection = async () => {
  const t = await getTranslations('privatisationPage');
  // SAFETY: privatisationPage.services in both committed catalogs is an array of strings.
  const services = t.raw('services') as string[];

  return (
    <section
      id="privatisation"
      className="relative z-[2] flex w-full scroll-mt-[90px] flex-col gap-[40px] px-[14px] md:scroll-mt-[120px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="mx-auto flex w-full max-w-[1340px] flex-col gap-[14px] md:gap-[30px]">
        <MotionH2 align="left">{t('heading')}</MotionH2>
        <AnimatedFadeUp
          as="p"
          delay={0.3}
          className="text-ink max-w-[350px] font-serif text-[24px] leading-[24px] font-normal md:max-w-[500px] md:text-[32px] md:leading-[32px] lg:max-w-[680px] lg:text-[40px] lg:leading-[40px]"
        >
          {t('tagline')}
        </AnimatedFadeUp>
      </header>

      <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[30px] md:grid-cols-2 md:gap-[50px]">
        <AnimatedFadeUp
          as="p"
          className="text-ink max-w-[560px] font-sans text-[16px] leading-[22.4px] font-normal tracking-[-0.04em] lg:text-[18px] lg:leading-[25.2px]"
        >
          {t('intro')}
        </AnimatedFadeUp>
        <AnimatedImageReveal className="relative aspect-[4/3] w-full overflow-hidden">
          <Image
            src="/photos/privatisation/sauna.jpg"
            alt={t('imageAlt')}
            fill
            sizes="(min-width: 810px) 50vw, 100vw"
            className="object-cover"
          />
        </AnimatedImageReveal>
      </div>

      <div className="mx-auto grid w-full max-w-[1340px] grid-cols-2 gap-[10px] md:grid-cols-4">
        {GRID_IMAGES.map((src, i) => (
          <AnimatedImageReveal
            key={src}
            delay={i * 0.08}
            className="relative aspect-square w-full overflow-hidden"
          >
            <Image
              src={src}
              alt={t('imageAlt')}
              fill
              sizes="(min-width: 810px) 25vw, 50vw"
              className="object-cover"
            />
          </AnimatedImageReveal>
        ))}
      </div>

      <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 gap-[40px] md:grid-cols-2 md:gap-[50px]">
        <AnimatedFadeUp className="flex flex-col gap-[14px]">
          <h3 className="text-ink font-serif text-[32px] leading-[32px] font-normal lg:text-[40px] lg:leading-[40px]">
            {t('optionsHeading')}
          </h3>
          <p className="text-ink max-w-[480px] font-sans text-[16px] leading-[22.4px] font-normal tracking-[-0.04em] lg:text-[18px] lg:leading-[25.2px]">
            {t('options')}
          </p>
        </AnimatedFadeUp>

        <AnimatedFadeUp delay={0.1} className="flex flex-col gap-[14px]">
          <h3 className="text-ink font-serif text-[32px] leading-[32px] font-normal lg:text-[40px] lg:leading-[40px]">
            {t('servicesHeading')}
          </h3>
          <p className="text-ink font-sans text-[16px] leading-[22.4px] font-normal tracking-[-0.04em] lg:text-[18px] lg:leading-[25.2px]">
            {t('servicesIntro')}
          </p>
          <ul className="text-ink flex flex-col font-sans text-[16px] leading-[22.4px] tracking-[-0.04em] lg:text-[18px]">
            {services.map((s) => (
              <li key={s} className="border-ink/15 border-t py-[10px]">
                {s}
              </li>
            ))}
          </ul>
        </AnimatedFadeUp>
      </div>

      <div className="mx-auto w-full max-w-[1340px]">
        <Link
          href="/contact"
          className="text-ink inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t('cta')}</MxpSlideUnderline>
        </Link>
      </div>
    </section>
  );
};
