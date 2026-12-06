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
import type { HousingIntentPageData } from '@/content/intent-pages';
import { Link } from '@/i18n/navigation';
import { customFaqJsonLd } from '@/lib/structured-data';

const BASE = 'https://leclosdupetitsaintthomas.com';

const buildBreadcrumbJsonLd = (locale: string, page: HousingIntentPageData) => {
  const prefix = locale === 'fr' ? '' : `/${locale}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        item: `${BASE}${prefix}`,
        name: locale === 'en' ? 'Home' : 'Accueil',
        position: 1,
      },
      {
        '@type': 'ListItem',
        item: `${BASE}${prefix}${page.path}`,
        name: page.breadcrumbName,
        position: 2,
      },
    ],
  };
};

const PlusMinusIcon = () => (
  <span
    aria-hidden
    className="text-ink relative grid h-5 w-5 shrink-0 place-items-center"
  >
    <span className="h-px w-[18px] bg-current" />
    <span className="absolute h-[18px] w-px bg-current transition-transform duration-300 group-open:scale-y-0" />
  </span>
);

/**
 * Editorial guide layout for leclosdupetitsaintthomas.com.
 * Follows the exact Bellevoire Framer system of /about and /hebergements/[slug]:
 * asymmetric split reveals, Instrument Serif lead statements, tight-tracked Inter,
 * hairline architectural ledgers, staggered 3-photo ParallaxImage gallery,
 * warm cream-2 band, native <details> FAQ accordion (100% SSR HTML crawlable),
 * and <ReserveCTA />.
 */
export const HousingIntentGuidePage = ({
  locale,
  page,
}: {
  locale: string;
  page: HousingIntentPageData;
}) => {
  const isEn = locale === 'en';
  const [leadPhoto] = page.gallery;

  return (
    <>
      <StructuredData
        data={[customFaqJsonLd(page.faqs), buildBreadcrumbJsonLd(locale, page)]}
      />
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          eyebrow={page.eyebrow}
          titleLine1={page.heroLine1}
          titleLine2={page.heroLine2}
          italicLine={2}
          titleVariant="stacked-center"
          taglineWidth={540}
          taglineWidthTablet={420}
          tagline={page.heroTagline}
          imageSrc={page.heroImage}
          imageAlt={page.heroAlt}
          imageBrightness={0.78}
        />

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] md:gap-[120px] md:pt-[120px] lg:gap-[160px] lg:pt-[160px]">
          {/* Editorial opening — asymmetric image + Instrument Serif lead statement (mirrors /about) */}
          <section className="bg-cream relative z-[2] w-full px-[14px] md:px-[50px]">
            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-center gap-[36px] md:grid-cols-[1fr_1.15fr] md:gap-[50px] lg:gap-[80px]">
              {leadPhoto ? (
                <AnimatedImageReveal className="relative aspect-[4/3] w-full overflow-hidden md:aspect-[5/6]">
                  <ParallaxImage
                    src={leadPhoto.src}
                    alt={leadPhoto.alt}
                    fill
                    sizes="(min-width: 1200px) 580px, (min-width: 810px) 45vw, 100vw"
                    className="object-cover"
                  />
                </AnimatedImageReveal>
              ) : null}

              <AnimatedFadeUp
                className="flex flex-col items-start gap-[24px] md:gap-[30px]"
                delay={0.1}
              >
                <p className="text-cream-4 font-sans text-[12px] leading-[16px] font-semibold tracking-[0.06em] uppercase">
                  {page.directAnswerLabel}
                </p>
                <p className="text-ink font-serif text-[22px] leading-[1.2] font-normal tracking-[-0.01em] md:text-[26px] lg:text-[32px] lg:leading-[1.18]">
                  {page.directAnswer}
                </p>
                <div className="flex flex-wrap gap-x-[36px] gap-y-[14px] pt-[6px]">
                  <Link
                    href="/book"
                    className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
                  >
                    <MxpSlideUnderline>
                      {isEn
                        ? 'Check live availability'
                        : 'Disponibilités & réservation'}
                    </MxpSlideUnderline>
                  </Link>
                  <Link
                    href="/contact"
                    className="text-cream-4 hover:text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase transition-colors lg:text-[16px] lg:leading-[16px]"
                  >
                    <MxpSlideUnderline>
                      {isEn
                        ? 'Request a bespoke quote'
                        : 'Demander un devis sur mesure'}
                    </MxpSlideUnderline>
                  </Link>
                </div>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* Architectural hairline ledger — semantic <table> with zero spreadsheet boxes */}
          <section className="px-[14px] md:px-[50px]">
            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[32px] md:gap-[50px]">
              <MotionH2 align="left" className="max-w-[900px]">
                {page.table.caption}
              </MotionH2>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-ink/20 border-b">
                      {page.table.headers.map((header) => (
                        <th
                          key={header}
                          scope="col"
                          className="text-cream-4 px-[16px] py-[14px] font-sans text-[11px] font-semibold tracking-[0.06em] uppercase first:pl-0 last:pr-0 lg:text-[12px]"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-ink/15 divide-y">
                    {page.table.rows.map((row) => (
                      <tr key={row[0]}>
                        {row.map((cell, idx) => (
                          <td
                            key={`${row[0]}-${idx}`}
                            className={
                              idx === 0
                                ? 'text-ink py-[20px] pr-[24px] pl-0 font-serif text-[20px] leading-[1.15] font-normal md:w-[26%] lg:text-[24px]'
                                : 'text-ink/80 px-[16px] py-[20px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] last:pr-0 lg:text-[16px] lg:leading-[22.4px]'
                            }
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Editorial chapters — asymmetric two-column layout matching /hebergements/[slug] */}
          <section className="px-[14px] md:px-[50px]">
            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[56px] md:gap-[80px]">
              {page.sections.map((section) => (
                <article
                  key={section.heading}
                  className="border-ink/15 grid grid-cols-1 gap-[20px] border-t pt-[36px] md:grid-cols-[5fr_7fr] md:gap-[50px] md:pt-[50px]"
                >
                  <h2 className="text-ink font-serif text-[28px] leading-[1.08] font-normal md:text-[36px] lg:text-[44px]">
                    {section.heading}
                  </h2>
                  <div className="flex flex-col gap-[16px]">
                    {section.paragraphs.map((paragraph) => (
                      <p
                        key={paragraph.slice(0, 48)}
                        className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]"
                      >
                        {paragraph}
                      </p>
                    ))}
                    {section.bullets ? (
                      <ul className="border-ink/15 mt-[8px] flex flex-col divide-y border-t border-b">
                        {section.bullets.map((bullet) => (
                          <li
                            key={bullet.slice(0, 48)}
                            className="text-ink/85 py-[12px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px] lg:leading-[22px]"
                          >
                            {bullet}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Staggered 3-image ParallaxImage gallery matching /hebergements/[slug] */}
          <section className="px-[14px] md:px-[50px]">
            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[10px] md:grid-cols-3">
              {page.gallery.map((photo, idx) => {
                const galleryAspects = [
                  'aspect-[440/424]',
                  'aspect-[440/520]',
                  'aspect-[440/340]',
                ];

                const aspectCls = galleryAspects[idx] ?? 'aspect-[440/424]';

                return (
                  <figure key={photo.src} className="flex flex-col gap-[10px]">
                    <AnimatedImageReveal
                      className={`relative w-full overflow-hidden ${aspectCls}`}
                      delay={idx * 0.1}
                    >
                      <ParallaxImage
                        src={photo.src}
                        alt={photo.alt}
                        fill
                        sizes="(min-width: 810px) 33vw, 100vw"
                        className="object-cover"
                      />
                    </AnimatedImageReveal>
                    <figcaption className="text-cream-4 font-sans text-[12px] leading-[16.8px] tracking-[-0.03em] lg:text-[14px]">
                      {photo.caption}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </section>

          {/* Warm cream-2 architectural band for sister restaurant synergy */}
          <section className="bg-cream-2 w-full px-[14px] py-[56px] md:px-[50px] md:py-[84px]">
            <div className="mx-auto flex w-full max-w-[1340px] flex-col justify-between gap-[28px] md:flex-row md:items-end md:gap-[50px]">
              <div className="flex max-w-[720px] flex-col gap-[14px]">
                <p className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
                  {isEn
                    ? 'Sister Michelin Bib Gourmand Restaurant · Steps Away'
                    : 'Restaurant partenaire Bib Gourmand Michelin · À quelques pas'}
                </p>
                <h2 className="text-ink font-serif text-[32px] leading-[1.04] font-normal md:text-[44px] lg:text-[56px]">
                  {page.sisterCallout.heading}
                </h2>
                <p className="text-ink/80 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {page.sisterCallout.body}
                </p>
              </div>
              <a
                href={page.sisterCallout.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink shrink-0 font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>
                  {page.sisterCallout.ctaLabel}
                </MxpSlideUnderline>
              </a>
            </div>
          </section>

          {/* Native <details> FAQ accordion — pixel-matched to FAQSection, 100% SSR HTML crawlable */}
          <section className="bg-cream flex w-full flex-col items-center px-[14px] md:px-[50px]">
            <header className="flex w-full max-w-[1340px] flex-col items-start gap-[14px]">
              <MotionH2 align="left">{page.faqHeading}</MotionH2>
            </header>

            <div className="mt-10 flex w-full max-w-[1340px] flex-col md:mt-[60px]">
              {page.faqs.map((faq) => (
                <details
                  key={faq.q}
                  className="border-ink/15 group border-b py-[22px] first:border-t md:py-[26px]"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left [&::-webkit-details-marker]:hidden">
                    <span className="text-ink font-serif text-[24px] leading-[26px] font-normal md:text-[32px] md:leading-[34px] lg:text-[38px] lg:leading-[40px]">
                      {faq.q}
                    </span>
                    <PlusMinusIcon />
                  </summary>
                  <p className="text-ink/75 mt-[16px] max-w-[68ch] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </section>

          {/* Quiet hairline index of related pages (zero boxed cards) */}
          <section className="px-[14px] pb-[40px] md:px-[50px] md:pb-[70px]">
            <div className="mx-auto flex w-full max-w-[1340px] flex-col">
              {page.relatedLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="border-ink/15 hover:bg-cream-2/35 group grid grid-cols-1 items-baseline gap-[8px] border-t py-[22px] transition-colors last:border-b md:grid-cols-[5fr_7fr] md:gap-[40px]"
                >
                  <span className="text-ink font-serif text-[22px] leading-[1.15] font-normal md:text-[28px]">
                    {item.title}
                  </span>
                  <span className="text-cream-4 group-hover:text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] transition-colors lg:text-[16px]">
                    {item.description}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <ReserveCTA />
      </main>
      <Footer />
    </>
  );
};
