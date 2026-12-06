import { MxpSlideUnderline } from '@/components/slide-underline';
import { getBookingRatesData } from '@/content/commercial';
import { Link } from '@/i18n/navigation';

/**
 * Server-rendered stay rates overview, capacity comparison, and booking rules
 * (deposit, cleaning, optional cotton linen, check-in/out, payment terms).
 * Used on /book (for all 3 configurations) and on /hebergements/[slug] (focused
 * on the active accommodation) so Googlebot and AI crawlers read concrete
 * booking terms without executing OpenPro JavaScript.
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
      <div className="border-ink/15 mx-auto flex w-full max-w-[1340px] flex-col gap-[40px] border-t pt-[50px] md:gap-[60px] md:pt-[80px]">
        <div className="flex flex-col gap-[14px]">
          <p className="text-ink/60 font-sans text-[12px] font-semibold tracking-[0.14em] uppercase">
            {slug ? catalog.slugSectionEyebrow : catalog.compareEyebrow}
          </p>
          <h2 className="text-ink font-serif text-[32px] leading-[1.05] font-normal md:text-[48px]">
            {slug ? catalog.slugSectionHeading : catalog.compareHeading}
          </h2>
          {slug ? null : (
            <p className="text-ink/80 max-w-[760px] font-sans text-[14px] leading-[21px] tracking-[-0.02em] lg:text-[16px] lg:leading-[24px]">
              {catalog.compareIntro}
            </p>
          )}
        </div>

        {/* Accommodation cards */}
        <div
          className={
            offers.length === 1
              ? 'grid grid-cols-1 gap-[24px]'
              : 'grid grid-cols-1 gap-[24px] lg:grid-cols-3'
          }
        >
          {offers.map((offer) => (
            <article
              key={offer.slug}
              className="border-ink/15 flex flex-col justify-between gap-[20px] border p-[24px] md:p-[32px]"
            >
              <div className="flex flex-col gap-[14px]">
                <div className="border-ink/15 flex items-baseline justify-between gap-4 border-b pb-[14px]">
                  <h3 className="text-ink font-serif text-[26px] leading-[1.1] font-normal md:text-[32px]">
                    {offer.name}
                  </h3>
                  <span className="text-ink shrink-0 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
                    {isEn
                      ? `Up to ${offer.maxGuests} guests`
                      : `Jusqu’à ${offer.maxGuests} pers.`}
                  </span>
                </div>

                <dl className="flex flex-col gap-[10px] font-sans text-[14px] leading-[20px] tracking-[-0.02em]">
                  <div>
                    <dt className="text-ink/55 text-[11px] font-semibold tracking-[0.08em] uppercase">
                      {isEn ? 'Configuration' : 'Configuration'}
                    </dt>
                    <dd className="text-ink mt-[2px]">
                      {isEn
                        ? `${offer.bedrooms} bedrooms · ${offer.bathrooms} bathrooms · 4★ Meublé de Tourisme`
                        : `${offer.bedrooms} chambres · ${offer.bathrooms} salles de bain · Meublé de Tourisme 4 étoiles`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55 text-[11px] font-semibold tracking-[0.08em] uppercase">
                      {isEn ? 'Wellness' : 'Bien-être'}
                    </dt>
                    <dd className="text-ink mt-[2px]">{offer.wellness}</dd>
                  </div>
                  <div>
                    <dt className="text-ink/55 text-[11px] font-semibold tracking-[0.08em] uppercase">
                      {isEn ? 'Outdoor space' : 'Extérieur'}
                    </dt>
                    <dd className="text-ink mt-[2px]">
                      {offer.outdoorSummary}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55 text-[11px] font-semibold tracking-[0.08em] uppercase">
                      {isEn ? 'Seasonal stays & rates' : 'Séjours & tarifs'}
                    </dt>
                    <dd className="text-ink mt-[2px]">{offer.rateSummary}</dd>
                  </div>
                  <div>
                    <dt className="text-ink/55 text-[11px] font-semibold tracking-[0.08em] uppercase">
                      {isEn ? 'Security deposit' : 'Caution'}
                    </dt>
                    <dd className="text-ink mt-[2px]">{offer.depositLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-ink/55 text-[11px] font-semibold tracking-[0.08em] uppercase">
                      {isEn ? 'Ideal for' : 'Idéal pour'}
                    </dt>
                    <dd className="text-ink/85 mt-[2px]">{offer.idealFor}</dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap gap-x-[24px] gap-y-[10px] pt-[6px]">
                {slug ? (
                  <Link
                    href="/book"
                    className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[14px]"
                  >
                    <MxpSlideUnderline>
                      {isEn
                        ? 'Check live availability & rates'
                        : 'Voir les disponibilités et tarifs'}
                    </MxpSlideUnderline>
                  </Link>
                ) : (
                  <Link
                    href={`/hebergements/${offer.slug}`}
                    className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[14px]"
                  >
                    <MxpSlideUnderline>
                      {isEn
                        ? 'View accommodation details'
                        : 'Découvrir ce gîte'}
                    </MxpSlideUnderline>
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>

        {/* Booking rules grid */}
        <div className="flex flex-col gap-[24px]">
          <div>
            <p className="text-ink/60 font-sans text-[12px] font-semibold tracking-[0.14em] uppercase">
              {catalog.rulesEyebrow}
            </p>
            <h3 className="text-ink mt-[8px] font-serif text-[26px] leading-[1.1] font-normal md:text-[36px]">
              {catalog.rulesHeading}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-[20px] md:grid-cols-2 lg:grid-cols-3">
            {catalog.rules.map((rule) => (
              <div
                key={rule.title}
                className="border-ink/15 flex flex-col gap-[8px] border-t pt-[16px]"
              >
                <h4 className="text-ink font-serif text-[20px] leading-[1.15] font-normal md:text-[24px]">
                  {rule.title}
                </h4>
                <p className="text-ink/80 font-sans text-[14px] leading-[20px] tracking-[-0.02em]">
                  {rule.body}
                </p>
              </div>
            ))}
          </div>

          <p className="text-ink/75 font-sans text-[14px] leading-[20px] tracking-[-0.02em]">
            {catalog.directBookingNote}
          </p>

          <div className="flex flex-wrap gap-x-[32px] gap-y-[12px]">
            <Link
              href="/contrat"
              className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[14px]"
            >
              <MxpSlideUnderline>{catalog.contractLinkLabel}</MxpSlideUnderline>
            </Link>
            <Link
              href="/services"
              className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[14px]"
            >
              <MxpSlideUnderline>{catalog.viewServicesLabel}</MxpSlideUnderline>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
