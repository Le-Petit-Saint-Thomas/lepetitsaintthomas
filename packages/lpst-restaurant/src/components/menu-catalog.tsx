import { getRestaurantMenuData } from '@/content/menus';
import { Link } from '@/i18n/navigation';

/**
 * Server-rendered semantic HTML version of the restaurant's seasonal set menus,
 * à la carte dishes, local Vendée producers, and dietary/payment details.
 * Paired with MenuSection's PDF viewer so every dish & price is crawlable
 * without JavaScript and readable on small screens.
 */
export const MenuCatalog = ({ locale }: { locale: string }) => {
  const catalog = getRestaurantMenuData(locale);

  return (
    <div className="bg-cream text-ink">
      {/* Intro */}
      <section className="mx-auto max-w-5xl px-5 pt-16 pb-12 text-center md:px-10 md:pt-20">
        <p className="text-label text-primary">{catalog.introEyebrow}</p>
        <h2 className="mt-3 font-serif text-[32px] leading-[1.1] italic md:text-[48px]">
          {catalog.introHeading}
        </h2>
        <p className="text-ink/80 font-barlow mx-auto mt-5 max-w-3xl text-base leading-relaxed">
          {catalog.introBody}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/booking"
            className="bg-primary font-barlow inline-block px-7 py-3 text-xs font-semibold tracking-[0.14em] text-white uppercase transition-opacity hover:opacity-90"
          >
            {catalog.bookingCta}
          </Link>
          <Link
            href="/offer"
            className="border-primary text-primary hover:bg-primary font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors hover:text-white"
          >
            {catalog.giftBoxCta}
          </Link>
          <Link
            href="/takeaway"
            className="border-ink/25 text-ink hover:border-ink font-barlow inline-block border px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase transition-colors"
          >
            {catalog.takeawayLinkCta}
          </Link>
        </div>
      </section>

      {/* Set menus */}
      <section className="border-border border-t bg-white py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10">
          <div className="text-center">
            <p className="text-label text-primary">{catalog.setMenusEyebrow}</p>
            <h2 className="mt-2 font-serif text-[30px] leading-[1.1] italic md:text-[42px]">
              {catalog.setMenusHeading}
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2">
            {catalog.setMenus.map((menu) => (
              <article
                key={menu.name}
                className="border-border bg-cream/60 flex flex-col justify-between border p-7 md:p-8"
              >
                <div>
                  <div className="border-border flex items-baseline justify-between gap-4 border-b pb-4">
                    <h3 className="font-serif text-2xl italic md:text-[28px]">
                      {menu.name}
                    </h3>
                    {menu.priceLabel ? (
                      <span className="text-primary font-barlow shrink-0 text-lg font-semibold">
                        {menu.priceLabel}
                      </span>
                    ) : null}
                  </div>

                  {menu.description ? (
                    <p className="text-ink/80 font-barlow mt-4 text-sm leading-relaxed">
                      {menu.description}
                    </p>
                  ) : null}

                  <ul className="mt-5 flex flex-col gap-3">
                    {menu.items.map((dish) => (
                      <li
                        key={dish.name}
                        className="border-border/70 border-l-2 pl-4"
                      >
                        <p className="font-barlow text-sm font-medium">
                          {dish.name}
                        </p>
                        {dish.description ? (
                          <p className="text-ink/75 font-barlow mt-1 text-sm leading-relaxed">
                            {dish.description}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>

                {menu.note ? (
                  <p className="text-muted-foreground font-barlow mt-6 text-xs">
                    {menu.note}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* À la carte */}
      <section className="border-border bg-cream border-t py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10">
          <div className="text-center">
            <p className="text-label text-primary">{catalog.aLaCarteEyebrow}</p>
            <h2 className="mt-2 font-serif text-[30px] leading-[1.1] italic md:text-[42px]">
              {catalog.aLaCarteHeading}
            </h2>
          </div>

          <div className="mt-12 grid gap-10 md:grid-cols-2">
            {catalog.aLaCarteSections.map((section) => (
              <div
                key={section.name}
                className="border-border border bg-white p-7 md:p-8"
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

      {/* Local Vendée producers */}
      <section className="border-border border-t bg-white py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10">
          <div className="text-center">
            <p className="text-label text-primary">
              {catalog.producersEyebrow}
            </p>
            <h2 className="mt-2 font-serif text-[30px] leading-[1.1] italic md:text-[42px]">
              {catalog.producersHeading}
            </h2>
            <p className="text-ink/80 font-barlow mx-auto mt-4 max-w-2xl text-sm leading-relaxed">
              {catalog.producersIntro}
            </p>
          </div>

          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {catalog.producers.map((producer) => (
              <li
                key={producer.name}
                className="border-border bg-cream/60 border p-5"
              >
                <p className="font-serif text-lg italic">{producer.name}</p>
                <p className="text-primary font-barlow mt-1 text-xs font-semibold tracking-wider uppercase">
                  {producer.location}
                </p>
                <p className="text-ink/80 font-barlow mt-2 text-sm leading-relaxed">
                  {producer.specialty}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Dietary, allergens & payment info */}
      <section className="border-border bg-cream border-t py-14 md:py-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-2 md:px-10">
          <div>
            <h3 className="font-serif text-2xl italic">
              {catalog.allergensHeading}
            </h3>
            <p className="text-ink/85 font-barlow mt-4 text-sm leading-relaxed">
              {catalog.dietaryNote}
            </p>
            <p className="text-muted-foreground font-barlow mt-3 text-xs leading-relaxed">
              {catalog.allergensBody}
            </p>
            <p className="text-ink/80 font-barlow mt-3 text-xs leading-relaxed">
              {catalog.pricePolicyNote}
            </p>
          </div>

          <div>
            <h3 className="font-serif text-2xl italic">
              {catalog.paymentsHeading}
            </h3>
            <ul className="font-barlow mt-4 flex flex-col gap-2 text-sm">
              {catalog.paymentsItems.map((item) => (
                <li key={item} className="text-ink/85">
                  · {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
