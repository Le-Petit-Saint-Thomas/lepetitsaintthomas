import Image from 'next/image';

import { Footer } from '@/components/footer';
import { InnerPageHero } from '@/components/inner-page-hero';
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

/**
 * Editorial intent & Vendée itinerary page layout for leclosdupetitsaintthomas.com.
 * Uses the exact luxury cream/ink/serif grammar of Le Clos while rendering a
 * direct-answer lead, structured comparison/distance table, authentic gallery,
 * FAQ section + FAQPage JSON-LD, and sister restaurant synergy callout.
 */
export const HousingIntentGuidePage = ({
  locale,
  page,
}: {
  locale: string;
  page: HousingIntentPageData;
}) => {
  const isEn = locale === 'en';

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

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[64px] pt-[64px] md:gap-[96px] md:pt-[100px]">
          {/* Direct-answer lead */}
          <section className="px-[14px] md:px-[50px]">
            <div className="border-ink/20 mx-auto max-w-[1100px] border-l-2 pl-[20px] md:pl-[32px]">
              <p className="text-ink/60 font-sans text-[12px] font-semibold tracking-[0.14em] uppercase">
                {page.directAnswerLabel}
              </p>
              <p className="text-ink mt-[14px] font-sans text-[16px] leading-[25px] tracking-[-0.02em] md:text-[18px] md:leading-[28px]">
                {page.directAnswer}
              </p>
              <div className="mt-[24px] flex flex-wrap gap-x-[32px] gap-y-[12px]">
                <Link
                  href="/book"
                  className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.04em] uppercase lg:text-[15px]"
                >
                  <MxpSlideUnderline>
                    {isEn
                      ? 'Check live availability & rates'
                      : 'Disponibilités & réservation directe'}
                  </MxpSlideUnderline>
                </Link>
                <Link
                  href="/contact"
                  className="text-ink/80 inline-block font-sans text-[12px] font-semibold tracking-[0.04em] uppercase lg:text-[15px]"
                >
                  <MxpSlideUnderline>
                    {isEn
                      ? 'Request a bespoke quote'
                      : 'Demander un devis personnalisé'}
                  </MxpSlideUnderline>
                </Link>
              </div>
            </div>
          </section>

          {/* Structured comparison / distance / capacity table */}
          <section className="px-[14px] md:px-[50px]">
            <div className="border-ink/15 mx-auto max-w-[1100px] border-t pt-[40px]">
              <h2 className="text-ink font-serif text-[28px] leading-[1.1] font-normal md:text-[42px]">
                {page.table.caption}
              </h2>
              <div className="mt-[28px] overflow-x-auto">
                <table className="border-ink/15 w-full border-collapse border text-left font-sans text-[14px]">
                  <thead className="bg-ink/5">
                    <tr>
                      {page.table.headers.map((header) => (
                        <th
                          key={header}
                          scope="col"
                          className="border-ink/15 text-ink border px-[16px] py-[12px] text-[11px] font-semibold tracking-[0.1em] uppercase"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {page.table.rows.map((row) => (
                      <tr key={row[0]} className="border-ink/15 border-b">
                        {row.map((cell, idx) => (
                          <td
                            key={`${row[0]}-${idx}`}
                            className={
                              idx === 0
                                ? 'border-ink/15 text-ink border px-[16px] py-[14px] font-medium'
                                : 'border-ink/15 text-ink/80 border px-[16px] py-[14px]'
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

          {/* Editorial sections */}
          <section className="px-[14px] md:px-[50px]">
            <div className="mx-auto flex max-w-[1100px] flex-col gap-[48px]">
              {page.sections.map((section) => (
                <article
                  key={section.heading}
                  className="border-ink/15 flex flex-col gap-[16px] border-t pt-[32px]"
                >
                  <h2 className="text-ink font-serif text-[28px] leading-[1.1] font-normal md:text-[42px]">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((paragraph) => (
                    <p
                      key={paragraph.slice(0, 48)}
                      className="text-ink/85 font-sans text-[15px] leading-[24px] tracking-[-0.02em] md:text-[16px] md:leading-[26px]"
                    >
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets ? (
                    <ul className="mt-[8px] flex flex-col gap-[12px]">
                      {section.bullets.map((bullet) => (
                        <li
                          key={bullet.slice(0, 48)}
                          className="border-ink/25 text-ink/85 border-l pl-[18px] font-sans text-[14px] leading-[22px] md:text-[15px]"
                        >
                          {bullet}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          {/* Authentic photography strip */}
          <section className="px-[14px] md:px-[50px]">
            <div className="mx-auto grid max-w-[1340px] grid-cols-1 gap-[20px] md:grid-cols-3">
              {page.gallery.map((photo) => (
                <figure key={photo.src} className="flex flex-col gap-[10px]">
                  <div className="relative aspect-[4/3] w-full overflow-hidden">
                    <Image
                      src={photo.src}
                      alt={photo.alt}
                      fill
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="text-ink/65 font-sans text-[13px]">
                    {photo.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>

          {/* Sister restaurant cross-domain callout */}
          <section className="px-[14px] md:px-[50px]">
            <div className="bg-ink text-cream mx-auto flex max-w-[1100px] flex-col justify-between gap-[24px] p-[28px] md:flex-row md:items-center md:p-[48px]">
              <div className="flex max-w-[680px] flex-col gap-[12px]">
                <p className="text-cream/70 font-sans text-[12px] font-semibold tracking-[0.14em] uppercase">
                  {isEn
                    ? 'Sister Michelin Bib Gourmand Restaurant · Steps Away'
                    : 'Restaurant partenaire Bib Gourmand Michelin · À quelques pas'}
                </p>
                <h2 className="font-serif text-[28px] leading-[1.1] font-normal md:text-[38px]">
                  {page.sisterCallout.heading}
                </h2>
                <p className="text-cream/85 font-sans text-[14px] leading-[22px] md:text-[15px]">
                  {page.sisterCallout.body}
                </p>
              </div>
              <a
                href={page.sisterCallout.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cream shrink-0 font-sans text-[12px] font-semibold tracking-[0.04em] uppercase lg:text-[14px]"
              >
                <MxpSlideUnderline>
                  {page.sisterCallout.ctaLabel}
                </MxpSlideUnderline>
              </a>
            </div>
          </section>

          {/* FAQ section */}
          <section className="px-[14px] md:px-[50px]">
            <div className="border-ink/15 mx-auto max-w-[1100px] border-t pt-[40px]">
              <h2 className="text-ink font-serif text-[28px] leading-[1.1] font-normal md:text-[42px]">
                {page.faqHeading}
              </h2>
              <dl className="mt-[28px] flex flex-col gap-[20px]">
                {page.faqs.map((faq) => (
                  <div
                    key={faq.q}
                    className="border-ink/15 flex flex-col gap-[8px] border p-[22px] md:p-[28px]"
                  >
                    <dt className="text-ink font-serif text-[22px] leading-[1.15] font-normal md:text-[26px]">
                      {faq.q}
                    </dt>
                    <dd className="text-ink/80 font-sans text-[14px] leading-[22px] md:text-[15px]">
                      {faq.a}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* Related links */}
          <section className="px-[14px] pb-[64px] md:px-[50px] md:pb-[96px]">
            <div className="mx-auto grid max-w-[1100px] grid-cols-1 gap-[20px] md:grid-cols-3">
              {page.relatedLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="border-ink/15 hover:border-ink/50 flex flex-col gap-[8px] border p-[22px] transition-colors"
                >
                  <span className="text-ink font-serif text-[22px] leading-[1.15] font-normal">
                    {item.title}
                  </span>
                  <span className="text-ink/75 font-sans text-[14px] leading-[20px]">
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
