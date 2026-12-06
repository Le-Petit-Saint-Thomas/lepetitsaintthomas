import { getTakeawayMenuData } from '@/content/menus';
import { Link } from '@/i18n/navigation';

/**
 * Server-rendered semantic HTML version of the takeaway menu (year-round
 * individual gourmet cocottes + seasonal holiday selection). Sits alongside
 * TakeawayViewer so every dish, price, and ordering step is crawlable without JS.
 */
export const TakeawayCatalog = ({ locale }: { locale: string }) => {
  const catalog = getTakeawayMenuData(locale);

  return (
    <div className="bg-cream text-ink">
      {/* Intro & steps */}
      <section className="mx-auto max-w-5xl px-5 pt-16 pb-12 text-center md:px-10 md:pt-20">
        <p className="text-label text-primary">{catalog.introEyebrow}</p>
        <h2 className="mt-3 font-serif text-[32px] leading-[1.1] italic md:text-[48px]">
          {catalog.introHeading}
        </h2>
        <p className="text-ink/80 font-barlow mx-auto mt-5 max-w-3xl text-base leading-relaxed">
          {catalog.introBody}
        </p>

        <div className="mt-10 grid gap-6 text-left md:grid-cols-3">
          {catalog.howToOrderSteps.map((step) => (
            <div key={step.title} className="border-border border bg-white p-6">
              <h3 className="text-primary font-serif text-xl italic">
                {step.title}
              </h3>
              <p className="text-ink/80 font-barlow mt-2 text-sm leading-relaxed">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Year-round takeaway */}
      <section className="border-border border-t bg-white py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10">
          <div className="text-center">
            <p className="text-label text-primary">{catalog.regularEyebrow}</p>
            <h2 className="mt-2 font-serif text-[30px] leading-[1.1] italic md:text-[42px]">
              {catalog.regularHeading}
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {catalog.regularSections.map((section) => (
              <div
                key={section.name}
                className="border-border bg-cream/60 border p-7"
              >
                <h3 className="border-border text-primary border-b pb-3 font-serif text-2xl italic">
                  {section.name}
                </h3>
                <ul className="mt-5 flex flex-col gap-5">
                  {section.items.map((dish) => (
                    <li
                      key={dish.name}
                      className="flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="font-barlow text-sm font-medium">
                          {dish.name}
                        </p>
                        {dish.description ? (
                          <p className="text-ink/75 font-barlow mt-1 text-sm leading-relaxed">
                            {dish.description}
                          </p>
                        ) : null}
                      </div>
                      {dish.priceLabel ? (
                        <span className="font-barlow shrink-0 text-sm font-semibold">
                          {dish.priceLabel}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Seasonal festive takeaway */}
      <section className="border-border bg-cream border-t py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10">
          <div className="text-center">
            <p className="text-label text-primary">{catalog.festiveEyebrow}</p>
            <h2 className="mt-2 font-serif text-[30px] leading-[1.1] italic md:text-[42px]">
              {catalog.festiveHeading}
            </h2>
            <p className="text-ink/80 font-barlow mx-auto mt-4 max-w-3xl text-sm leading-relaxed">
              {catalog.festiveNote}
            </p>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2">
            {catalog.festiveSections.map((section) => (
              <div
                key={section.name}
                className="border-border border bg-white p-7"
              >
                <h3 className="border-border text-primary border-b pb-3 font-serif text-2xl italic">
                  {section.name}
                </h3>
                <ul className="mt-5 flex flex-col gap-5">
                  {section.items.map((dish) => (
                    <li
                      key={dish.name}
                      className="flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="font-barlow text-sm font-medium">
                          {dish.name}
                        </p>
                        {dish.description ? (
                          <p className="text-ink/75 font-barlow mt-1 text-sm leading-relaxed">
                            {dish.description}
                          </p>
                        ) : null}
                      </div>
                      {dish.priceLabel ? (
                        <span className="font-barlow shrink-0 text-sm font-semibold">
                          {dish.priceLabel}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Dietary + Le Clos delivery cross-note */}
          <div className="border-border mt-12 border bg-white p-7 md:p-8">
            <p className="text-ink/85 font-barlow text-sm leading-relaxed">
              {catalog.dietaryNote}
            </p>
            <p className="text-ink/85 font-barlow mt-3 text-sm leading-relaxed">
              {catalog.leClosNote}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/booking"
                className="bg-primary font-barlow inline-block px-7 py-3 text-xs font-semibold tracking-[0.14em] text-white uppercase transition-opacity hover:opacity-90"
              >
                {catalog.bookingCta}
              </Link>
              <Link
                href="/menu"
                className="border-primary text-primary hover:bg-primary font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors hover:text-white"
              >
                {catalog.menuLinkCta}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
