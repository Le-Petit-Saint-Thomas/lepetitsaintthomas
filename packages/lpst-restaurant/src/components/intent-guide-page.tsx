import Image from 'next/image';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { InnerPageHero } from '@/components/inner-page-hero';
import { JsonLd } from '@/components/json-ld';
import type { RestaurantIntentPageData } from '@/content/intent-pages';
import { Link } from '@/i18n/navigation';
import { faqPageSchema, restaurantSchema } from '@/lib/structured-data';

/**
 * Editorial intent guide layout for lepetitsaintthomas.com.
 * Keeps the house visual grammar (InnerPageHero, cream/white alternating bands,
 * Goudy italic display headings, Barlow body, sharp editorial borders) while
 * delivering direct-answer lead copy, structured tables, authentic photography,
 * and FAQPage JSON-LD.
 */
export const IntentGuidePage = ({
  locale,
  page,
}: {
  locale: string;
  page: RestaurantIntentPageData;
}) => {
  const isEn = locale === 'en';

  return (
    <>
      <JsonLd data={[restaurantSchema(locale), faqPageSchema(page.faqs)]} />
      <Breadcrumbs
        locale={locale}
        items={[{ name: page.breadcrumbName, path: page.path }]}
      />

      <InnerPageHero
        eyebrow={page.eyebrow}
        title={page.title}
        image={page.heroImage}
        alt={page.heroAlt}
      />

      {/* Direct-answer lead (first 60 words) */}
      <section className="bg-cream text-ink py-14 md:py-20">
        <div className="mx-auto max-w-5xl px-5 md:px-10">
          <div className="border-primary/40 border-l-2 bg-white p-7 md:p-10">
            <p className="text-label text-primary">{page.directAnswerLabel}</p>
            <p className="font-barlow mt-4 text-base leading-relaxed font-normal md:text-lg">
              {page.directAnswer}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {page.ctas.map((cta) =>
                cta.external ? (
                  <a
                    key={cta.href + cta.label}
                    href={cta.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      cta.primary
                        ? 'bg-primary font-barlow inline-block px-7 py-3 text-xs font-semibold tracking-[0.14em] text-white uppercase transition-opacity hover:opacity-90'
                        : 'border-primary text-primary hover:bg-primary font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors hover:text-white'
                    }
                  >
                    {cta.label}
                  </a>
                ) : (
                  <Link
                    key={cta.href + cta.label}
                    href={cta.href}
                    className={
                      cta.primary
                        ? 'bg-primary font-barlow inline-block px-7 py-3 text-xs font-semibold tracking-[0.14em] text-white uppercase transition-opacity hover:opacity-90'
                        : 'border-primary text-primary hover:bg-primary font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors hover:text-white'
                    }
                  >
                    {cta.label}
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Structured comparison / pricing / distance table */}
      <section className="border-border border-t bg-white py-14 md:py-20">
        <div className="mx-auto max-w-5xl px-5 md:px-10">
          <h2 className="font-serif text-[28px] leading-[1.15] italic md:text-[38px]">
            {page.table.caption}
          </h2>
          <div className="mt-8 overflow-x-auto">
            <table className="border-border font-barlow w-full border-collapse border text-left text-sm">
              <thead className="bg-cream">
                <tr>
                  {page.table.headers.map((header) => (
                    <th
                      key={header}
                      scope="col"
                      className="border-border text-ink border px-4 py-3 text-xs font-semibold tracking-[0.1em] uppercase"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.table.rows.map((row) => (
                  <tr
                    key={row[0]}
                    className="border-border even:bg-cream/35 border-b"
                  >
                    {row.map((cell, idx) => (
                      <td
                        key={`${row[0]}-${idx}`}
                        className={
                          idx === 0
                            ? 'border-border text-ink border px-4 py-3.5 font-medium'
                            : 'border-border text-ink/85 border px-4 py-3.5'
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

      {/* Editorial deep-dive sections */}
      <section className="border-border bg-cream border-t py-14 md:py-20">
        <div className="mx-auto flex max-w-5xl flex-col gap-12 px-5 md:px-10">
          {page.sections.map((section) => (
            <article key={section.heading} className="flex flex-col gap-4">
              <h2 className="font-serif text-[28px] leading-[1.15] italic md:text-[38px]">
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 48)}
                  className="text-ink/85 font-barlow text-base leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets ? (
                <ul className="mt-2 flex flex-col gap-3">
                  {section.bullets.map((bullet) => (
                    <li
                      key={bullet.slice(0, 48)}
                      className="border-primary/40 text-ink/85 font-barlow border-l-2 bg-white px-5 py-3.5 text-sm leading-relaxed md:text-base"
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
      <section className="border-border border-t bg-white py-14 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10">
          <div className="grid gap-6 md:grid-cols-3">
            {page.gallery.map((photo) => (
              <figure key={photo.src} className="flex flex-col gap-3">
                <div className="relative aspect-[4/3] w-full overflow-hidden">
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    fill
                    sizes="(min-width: 768px) 33vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="text-muted-foreground font-barlow text-xs">
                  {photo.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Sister property cross-domain synergy callout */}
      <section className="bg-primary py-14 text-white md:py-18">
        <div className="mx-auto flex max-w-5xl flex-col gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-10">
          <div className="max-w-2xl">
            <p className="text-label text-white/80">
              {isEn
                ? 'Sister 4★ Heritage Property · Steps Away'
                : 'Hébergement partenaire 4★ · À quelques pas'}
            </p>
            <h2 className="mt-2 font-serif text-[28px] leading-[1.15] italic md:text-[36px]">
              {page.sisterCallout.heading}
            </h2>
            <p className="font-barlow mt-3 text-sm leading-relaxed text-white/90 md:text-base">
              {page.sisterCallout.body}
            </p>
          </div>
          <a
            href={page.sisterCallout.href}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary font-barlow shrink-0 border border-white px-7 py-3.5 text-center text-xs font-semibold tracking-[0.14em] text-white uppercase transition-colors hover:bg-white"
          >
            {page.sisterCallout.ctaLabel}
          </a>
        </div>
      </section>

      {/* FAQ section */}
      <section className="border-border bg-cream border-t py-14 md:py-20">
        <div className="mx-auto max-w-5xl px-5 md:px-10">
          <h2 className="font-serif text-[28px] leading-[1.15] italic md:text-[38px]">
            {page.faqHeading}
          </h2>
          <dl className="mt-8 flex flex-col gap-5">
            {page.faqs.map((faq) => (
              <div
                key={faq.q}
                className="border-border border bg-white p-6 md:p-7"
              >
                <dt className="font-serif text-xl italic md:text-2xl">
                  {faq.q}
                </dt>
                <dd className="text-ink/85 font-barlow mt-3 text-sm leading-relaxed md:text-base">
                  {faq.a}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Final CTA + related internal links */}
      <section className="border-border border-t bg-white py-14 md:py-20">
        <div className="mx-auto max-w-5xl px-5 md:px-10">
          <div className="bg-cream border-border border p-8 text-center md:p-12">
            <h2 className="font-serif text-[28px] leading-[1.15] italic md:text-[40px]">
              {page.ctaHeading}
            </h2>
            <p className="text-ink/80 font-barlow mx-auto mt-4 max-w-2xl text-sm leading-relaxed md:text-base">
              {page.ctaBody}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              {page.ctas.map((cta) =>
                cta.external ? (
                  <a
                    key={`bottom-${cta.href}-${cta.label}`}
                    href={cta.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      cta.primary
                        ? 'bg-primary font-barlow inline-block px-7 py-3 text-xs font-semibold tracking-[0.14em] text-white uppercase transition-opacity hover:opacity-90'
                        : 'border-primary text-primary hover:bg-primary font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors hover:text-white'
                    }
                  >
                    {cta.label}
                  </a>
                ) : (
                  <Link
                    key={`bottom-${cta.href}-${cta.label}`}
                    href={cta.href}
                    className={
                      cta.primary
                        ? 'bg-primary font-barlow inline-block px-7 py-3 text-xs font-semibold tracking-[0.14em] text-white uppercase transition-opacity hover:opacity-90'
                        : 'border-primary text-primary hover:bg-primary font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors hover:text-white'
                    }
                  >
                    {cta.label}
                  </Link>
                )
              )}
            </div>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {page.relatedLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="border-border hover:border-primary flex flex-col gap-2 border p-6 transition-colors"
              >
                <span className="text-primary font-serif text-xl italic">
                  {link.title}
                </span>
                <span className="text-ink/75 font-barlow text-sm leading-relaxed">
                  {link.description}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
};
