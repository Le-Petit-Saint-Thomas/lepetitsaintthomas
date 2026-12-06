import { MxpSlideUnderline } from '@/components/slide-underline';
import { getBookingRatesData } from '@/content/commercial';
import { Link } from '@/i18n/navigation';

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
 * Bellevoire-native hairline ledger + collapsible <details> stay conditions for
 * /book (comparing all 3 properties) and /hebergements/[slug] (single property).
 * Keeps /book and housing pages sleek and uncluttered while keeping 100% of
 * rates, capacities, deposit, linen, and check-in terms in raw SSR HTML.
 */
export const BookingRatesSummary = ({
  locale,
  slug,
}: {
  locale: string;
  slug?: string;
}) => {
  const catalog = getBookingRatesData(locale);

  const offers = slug
    ? catalog.offers.filter((offer) => offer.slug === slug)
    : catalog.offers;

  const isEn = locale === 'en';

  return (
    <section className="bg-cream relative z-[2] w-full px-[14px] md:px-[50px]">
      <div className="border-ink/15 mx-auto flex w-full max-w-[1340px] flex-col gap-[36px] border-t pt-[50px] md:gap-[50px] md:pt-[70px]">
        <header className="flex flex-col gap-[12px]">
          <p className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
            {slug ? catalog.slugSectionEyebrow : catalog.compareEyebrow}
          </p>
          <h2 className="text-ink font-serif text-[32px] leading-[1.04] font-normal md:text-[48px] lg:text-[56px]">
            {slug ? catalog.slugSectionHeading : catalog.compareHeading}
          </h2>
          {slug ? null : (
            <p className="text-cream-4 max-w-[680px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
              {catalog.compareIntro}
            </p>
          )}
        </header>

        {/* Open architectural hairline rows (zero boxed cards) */}
        <div className="divide-ink/15 border-ink/15 divide-y border-t border-b">
          {offers.map((offer) => (
            <article
              key={offer.slug}
              className="grid grid-cols-1 gap-[20px] py-[28px] md:grid-cols-[4fr_8fr] md:gap-[50px] md:py-[36px]"
            >
              <div className="flex flex-col gap-[8px]">
                <h3 className="text-ink font-serif text-[26px] leading-[1.08] font-normal md:text-[34px]">
                  {offer.name}
                </h3>
                <p className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.04em] uppercase">
                  {isEn
                    ? `Up to ${offer.maxGuests} guests · ${offer.bedrooms} bedrooms · ${offer.bathrooms} baths · 4★`
                    : `Jusqu’à ${offer.maxGuests} pers. · ${offer.bedrooms} ch. · ${offer.bathrooms} SdB · 4★`}
                </p>
                <div className="pt-[8px]">
                  {slug ? (
                    <Link
                      href="/book"
                      className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
                    >
                      <MxpSlideUnderline>
                        {isEn
                          ? 'Check live availability'
                          : 'Voir les disponibilités'}
                      </MxpSlideUnderline>
                    </Link>
                  ) : (
                    <Link
                      href={`/hebergements/${offer.slug}`}
                      className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
                    >
                      <MxpSlideUnderline>
                        {isEn ? 'Explore this house' : 'Découvrir ce gîte'}
                      </MxpSlideUnderline>
                    </Link>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-x-[36px] gap-y-[16px] sm:grid-cols-2">
                <div>
                  <dt className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                    {isEn ? 'Wellness & outdoors' : 'Bien-être & extérieur'}
                  </dt>
                  <dd className="text-ink mt-[4px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px]">
                    {offer.wellness} — {offer.outdoorSummary}
                  </dd>
                </div>
                <div>
                  <dt className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                    {isEn ? 'Seasonal stays & rates' : 'Séjours & tarifs'}
                  </dt>
                  <dd className="text-ink mt-[4px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px]">
                    {offer.rateSummary}
                  </dd>
                </div>
                <div>
                  <dt className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                    {isEn ? 'Security deposit' : 'Caution'}
                  </dt>
                  <dd className="text-ink mt-[4px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px]">
                    {offer.depositLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                    {isEn ? 'Ideal for' : 'Idéal pour'}
                  </dt>
                  <dd className="text-ink/80 mt-[4px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px]">
                    {offer.idealFor}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>

        {/* Native <details> booking conditions — compact until expanded, 100% SSR HTML crawlable */}
        <details className="border-ink/15 group border-b pb-[24px]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-[6px] text-left [&::-webkit-details-marker]:hidden">
            <div>
              <p className="text-cream-4 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                {catalog.rulesEyebrow}
              </p>
              <span className="text-ink mt-[4px] block font-serif text-[24px] leading-[1.1] font-normal md:text-[32px]">
                {catalog.rulesHeading}
              </span>
            </div>
            <PlusMinusIcon />
          </summary>

          <div className="mt-[28px] grid grid-cols-1 gap-x-[40px] gap-y-[24px] md:grid-cols-2 lg:grid-cols-3">
            {catalog.rules.map((rule) => (
              <div
                key={rule.title}
                className="border-ink/15 flex flex-col gap-[6px] border-t pt-[16px]"
              >
                <h4 className="text-ink font-serif text-[20px] leading-[1.15] font-normal md:text-[24px]">
                  {rule.title}
                </h4>
                <p className="text-ink/80 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em]">
                  {rule.body}
                </p>
              </div>
            ))}
          </div>

          <p className="text-cream-4 mt-[24px] max-w-[780px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em]">
            {catalog.directBookingNote}
          </p>
        </details>

        <div className="flex flex-wrap gap-x-[36px] gap-y-[12px]">
          <Link
            href="/contrat"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{catalog.contractLinkLabel}</MxpSlideUnderline>
          </Link>
          <Link
            href="/services"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{catalog.viewServicesLabel}</MxpSlideUnderline>
          </Link>
          <Link
            href="/sejour-gastronomique-vendee"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>
              {isEn ? 'Gastronomic stay & dining' : 'Séjour gastronomique'}
            </MxpSlideUnderline>
          </Link>
        </div>
      </div>
    </section>
  );
};
