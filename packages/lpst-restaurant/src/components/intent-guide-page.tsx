import { Breadcrumbs } from '@/components/breadcrumbs';
import { ContactBanner } from '@/components/contact-banner';
import { InnerPageHero } from '@/components/inner-page-hero';
import { JsonLd } from '@/components/json-ld';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { Eyebrow, Section } from '@/components/section';
import type { RestaurantIntentPageData } from '@/content/intent-pages';
import { Link } from '@/i18n/navigation';
import { faqPageSchema, restaurantSchema } from '@/lib/structured-data';

const primaryBtn =
  'inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary';

const outlineBtn =
  'inline-flex items-center justify-center border border-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary transition-colors duration-300 hover:bg-primary hover:text-white';

/**
 * Editorial guide layout for lepetitsaintthomas.com.
 * Follows the exact Pause Graphique visual system of /restaurant and /catering:
 * <Section> / <Section tinted>, <MotionH2>, <ParallaxImage>, hairline ledgers,
 * native <details> FAQ accordion (100% SSR crawlable), and <ContactBanner>.
 */
export const IntentGuidePage = ({
  locale,
  page,
}: {
  locale: string;
  page: RestaurantIntentPageData;
}) => {
  const isEn = locale === 'en';
  const [firstSection, ...restSections] = page.sections;
  const [leadPhoto, ...secondaryPhotos] = page.gallery;
  const [primaryCta] = page.ctas;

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

      {/* Editorial opening statement (direct answer in the first 60 words) */}
      <Section tinted>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
          <Eyebrow>{page.directAnswerLabel}</Eyebrow>
          <AnimatedFadeUp
            as="p"
            className="text-foreground/85 font-barlow text-base leading-relaxed font-light md:text-lg"
          >
            {page.directAnswer}
          </AnimatedFadeUp>
          <AnimatedFadeUp className="mt-2 flex flex-wrap justify-center gap-3">
            {page.ctas.map((cta) =>
              cta.external ? (
                <a
                  key={cta.href + cta.label}
                  href={cta.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cta.primary ? primaryBtn : outlineBtn}
                >
                  {cta.label}
                </a>
              ) : (
                <Link
                  key={cta.href + cta.label}
                  href={cta.href}
                  className={cta.primary ? primaryBtn : outlineBtn}
                >
                  {cta.label}
                </Link>
              )
            )}
          </AnimatedFadeUp>
        </div>
      </Section>

      {/* First editorial narrative paired with authentic photography (mirrors /restaurant) */}
      {firstSection ? (
        <Section>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            {leadPhoto ? (
              <AnimatedFadeUp className="relative mx-auto aspect-[4/3] w-full overflow-hidden">
                <ParallaxImage
                  src={leadPhoto.src}
                  alt={leadPhoto.alt}
                  fill
                  sizes="(max-width: 1024px) 95vw, 45vw"
                  className="object-cover"
                />
              </AnimatedFadeUp>
            ) : null}
            <div className="flex flex-col items-start gap-6">
              <MotionH2 align="left">{firstSection.heading}</MotionH2>
              {firstSection.paragraphs.map((paragraph) => (
                <AnimatedFadeUp
                  key={paragraph.slice(0, 48)}
                  as="p"
                  className="font-barlow text-foreground/80 max-w-prose text-[15px] leading-relaxed font-light"
                >
                  {paragraph}
                </AnimatedFadeUp>
              ))}
              {firstSection.bullets ? (
                <ul className="border-border/80 mt-1 flex w-full flex-col divide-y border-t border-b">
                  {firstSection.bullets.map((bullet) => (
                    <li
                      key={bullet.slice(0, 48)}
                      className="font-barlow text-foreground/80 py-3 text-sm leading-relaxed font-light"
                    >
                      {bullet}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </Section>
      ) : null}

      {/* Minimal hairline editorial ledger (semantic <table> without spreadsheet chrome) */}
      <Section tinted>
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <MotionH2>{page.table.caption}</MotionH2>
          </div>
          <div className="mt-10 overflow-x-auto">
            <table className="font-barlow w-full border-collapse text-left">
              <thead>
                <tr className="border-primary/30 border-b">
                  {page.table.headers.map((header) => (
                    <th
                      key={header}
                      scope="col"
                      className="text-primary px-4 py-3.5 text-[11px] font-semibold tracking-[0.18em] uppercase first:pl-0 last:pr-0"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-border/70 divide-y">
                {page.table.rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, idx) => (
                      <td
                        key={`${row[0]}-${idx}`}
                        className={
                          idx === 0
                            ? 'text-foreground py-5 pr-6 pl-0 font-serif text-xl leading-snug italic md:w-[28%]'
                            : 'text-foreground/80 px-4 py-5 text-[15px] leading-relaxed font-light last:pr-0'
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
      </Section>

      {/* Remaining editorial chapters in airy two-column split */}
      {restSections.length > 0 ? (
        <Section>
          <div className="mx-auto flex max-w-5xl flex-col gap-16">
            {restSections.map((section, idx) => (
              <article
                key={section.heading}
                className={
                  idx > 0
                    ? 'border-border/70 grid gap-8 border-t pt-14 lg:grid-cols-[5fr_7fr] lg:gap-14'
                    : 'grid gap-8 lg:grid-cols-[5fr_7fr] lg:gap-14'
                }
              >
                <div className="flex flex-col items-start">
                  <h2 className="font-serif text-3xl leading-[1.12] italic md:text-[38px]">
                    {section.heading}
                  </h2>
                </div>
                <div className="flex flex-col gap-5">
                  {section.paragraphs.map((paragraph) => (
                    <p
                      key={paragraph.slice(0, 48)}
                      className="font-barlow text-foreground/80 text-[15px] leading-relaxed font-light"
                    >
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets ? (
                    <ul className="border-border/70 mt-2 flex flex-col divide-y border-t border-b">
                      {section.bullets.map((bullet) => (
                        <li
                          key={bullet.slice(0, 48)}
                          className="font-barlow text-foreground/80 py-3.5 text-[15px] leading-relaxed font-light"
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

          {secondaryPhotos.length > 0 ? (
            <div className="mx-auto mt-16 grid max-w-5xl gap-8 md:grid-cols-2">
              {secondaryPhotos.map((photo) => (
                <figure key={photo.src} className="flex flex-col gap-3">
                  <div className="relative aspect-[4/3] w-full overflow-hidden">
                    <ParallaxImage
                      src={photo.src}
                      alt={photo.alt}
                      fill
                      sizes="(min-width: 768px) 45vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="text-muted-foreground font-serif text-sm italic">
                    {photo.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : null}
        </Section>
      ) : null}

      {/* Sister property cross-domain editorial note */}
      <Section tinted>
        <div className="mx-auto grid max-w-5xl items-center gap-8 lg:grid-cols-[1fr_auto] lg:gap-14">
          <div className="flex flex-col items-start gap-4">
            <Eyebrow>
              {isEn
                ? 'Sister 4★ Heritage Property · Steps Away'
                : 'Hébergement partenaire 4★ · À quelques pas'}
            </Eyebrow>
            <MotionH2 align="left">{page.sisterCallout.heading}</MotionH2>
            <p className="font-barlow text-foreground/80 max-w-2xl text-[15px] leading-relaxed font-light">
              {page.sisterCallout.body}
            </p>
          </div>
          <a
            href={page.sisterCallout.href}
            target="_blank"
            rel="noopener noreferrer"
            className={outlineBtn}
          >
            {page.sisterCallout.ctaLabel}
          </a>
        </div>
      </Section>

      {/* Native <details> FAQ accordion — refined hairlines, 100% SSR HTML crawlable */}
      <Section>
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <MotionH2>{page.faqHeading}</MotionH2>
          </div>
          <div className="border-border/80 mt-12 divide-y border-t border-b">
            {page.faqs.map((faq) => (
              <details key={faq.q} className="group py-5 md:py-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left [&::-webkit-details-marker]:hidden">
                  <span className="text-foreground group-hover:text-primary font-serif text-xl leading-snug italic transition-colors md:text-2xl">
                    {faq.q}
                  </span>
                  <span
                    aria-hidden
                    className="text-primary relative grid size-5 shrink-0 place-items-center"
                  >
                    <span className="h-px w-4 bg-current" />
                    <span className="absolute h-4 w-px bg-current transition-transform duration-300 group-open:scale-y-0" />
                  </span>
                </summary>
                <p className="font-barlow text-foreground/80 mt-4 max-w-3xl text-[15px] leading-relaxed font-light">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>

          {/* Discreet editorial cross-links */}
          <div className="mt-14 grid gap-8 md:grid-cols-3">
            {page.relatedLinks.map((related) => (
              <Link
                key={related.href}
                href={related.href}
                className="border-border/80 hover:border-primary group flex flex-col gap-2 border-t pt-5 transition-colors"
              >
                <span className="text-foreground group-hover:text-primary font-serif text-xl italic transition-colors">
                  {related.title}
                </span>
                <span className="text-foreground/70 font-barlow text-sm leading-relaxed font-light">
                  {related.description}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </Section>

      {/* Signature full-bleed contact/booking banner matching /restaurant & /catering */}
      <ContactBanner
        image="/photos/restaurant/footer.jpg"
        alt={page.heroAlt}
        heading={page.ctaHeading}
        cta={
          primaryCta
            ? { href: primaryCta.href, label: primaryCta.label }
            : {
                href: '/booking',
                label: isEn ? 'Book a table' : 'Réserver une table',
              }
        }
      />
    </>
  );
};
