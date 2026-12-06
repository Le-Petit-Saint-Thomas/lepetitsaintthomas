import { MotionH2 } from '@/components/motion/motion-h-2';
import { Eyebrow, Section } from '@/components/section';
import { getRestaurantMenuData } from '@/content/menus';
import { Link } from '@/i18n/navigation';

const primaryBtn =
  'inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary';

const outlineBtn =
  'inline-flex items-center justify-center border border-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary transition-colors duration-300 hover:bg-primary hover:text-white';

/**
 * Server-rendered printed-carte typography for the restaurant's seasonal set
 * menus, à la carte dishes, local Vendée producers, and dietary/payment details.
 * Keeps MenuSection's PDF viewer above intact while matching Pause Graphique's
 * airy hairline editorial system with zero boxed cards.
 */
export const MenuCatalog = ({ locale }: { locale: string }) => {
  const catalog = getRestaurantMenuData(locale);

  return (
    <div className="text-foreground">
      {/* Editorial lead */}
      <Section tinted>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
          <Eyebrow>{catalog.introEyebrow}</Eyebrow>
          <MotionH2>{catalog.introHeading}</MotionH2>
          <p className="text-foreground/80 font-barlow text-[15px] leading-relaxed font-light">
            {catalog.introBody}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            <Link href="/booking" className={primaryBtn}>
              {catalog.bookingCta}
            </Link>
            <Link href="/offer" className={outlineBtn}>
              {catalog.giftBoxCta}
            </Link>
            <Link href="/takeaway" className={outlineBtn}>
              {catalog.takeawayLinkCta}
            </Link>
          </div>
        </div>
      </Section>

      {/* Set menus — open printed-carte columns with delicate hairlines */}
      <Section>
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col items-center gap-3 text-center">
            <Eyebrow>{catalog.setMenusEyebrow}</Eyebrow>
            <MotionH2>{catalog.setMenusHeading}</MotionH2>
          </div>

          <div className="mt-14 grid gap-x-14 gap-y-12 md:grid-cols-2">
            {catalog.setMenus.map((menu) => (
              <article
                key={menu.name}
                className="border-border flex flex-col justify-between border-t pt-7"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-serif text-2xl italic md:text-[30px]">
                      {menu.name}
                    </h3>
                    {menu.priceLabel ? (
                      <span className="text-primary shrink-0 font-serif text-xl italic">
                        {menu.priceLabel}
                      </span>
                    ) : null}
                  </div>

                  {menu.description ? (
                    <p className="text-foreground/75 font-barlow mt-3 text-sm leading-relaxed font-light">
                      {menu.description}
                    </p>
                  ) : null}

                  <ul className="mt-5 flex flex-col gap-3.5">
                    {menu.items.map((dish) => (
                      <li key={dish.name}>
                        <p className="text-foreground font-barlow text-[15px] font-normal">
                          {dish.name}
                        </p>
                        {dish.description ? (
                          <p className="text-foreground/70 font-barlow mt-0.5 text-sm leading-relaxed font-light">
                            {dish.description}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>

                {menu.note ? (
                  <p className="text-muted-foreground font-barlow mt-5 text-xs font-light italic">
                    {menu.note}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </Section>

      {/* À la carte — classic fine-dining hairline typography */}
      <Section tinted>
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col items-center gap-3 text-center">
            <Eyebrow>{catalog.aLaCarteEyebrow}</Eyebrow>
            <MotionH2>{catalog.aLaCarteHeading}</MotionH2>
          </div>

          <div className="mt-14 grid gap-x-14 gap-y-12 md:grid-cols-2">
            {catalog.aLaCarteSections.map((section) => (
              <div key={section.name} className="border-border border-t pt-7">
                <h3 className="text-primary font-serif text-2xl italic md:text-[28px]">
                  {section.name}
                </h3>
                <ul className="divide-border/60 mt-5 divide-y">
                  {section.items.map((dish) => (
                    <li
                      key={dish.name}
                      className="flex items-baseline justify-between gap-4 py-3.5 first:pt-0"
                    >
                      <div>
                        <p className="text-foreground font-barlow text-[15px] font-normal">
                          {dish.name}
                        </p>
                        {dish.description ? (
                          <p className="text-foreground/70 font-barlow mt-0.5 text-sm leading-relaxed font-light">
                            {dish.description}
                          </p>
                        ) : null}
                      </div>
                      {dish.priceLabel ? (
                        <span className="text-foreground/85 shrink-0 font-serif text-base italic">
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
      </Section>

      {/* Local Vendée producers & practical details */}
      <Section>
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col items-center gap-3 text-center">
            <Eyebrow>{catalog.producersEyebrow}</Eyebrow>
            <MotionH2>{catalog.producersHeading}</MotionH2>
            <p className="text-foreground/80 font-barlow max-w-2xl text-[15px] leading-relaxed font-light">
              {catalog.producersIntro}
            </p>
          </div>

          <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {catalog.producers.map((producer) => (
              <li key={producer.name} className="border-border border-t pt-4">
                <p className="font-serif text-lg italic">{producer.name}</p>
                <p className="text-primary font-barlow mt-1 text-[11px] font-semibold tracking-[0.14em] uppercase">
                  {producer.location}
                </p>
                <p className="text-foreground/75 font-barlow mt-2 text-sm leading-relaxed font-light">
                  {producer.specialty}
                </p>
              </li>
            ))}
          </ul>

          <div className="border-border mt-16 grid gap-10 border-t pt-12 md:grid-cols-2">
            <div>
              <h3 className="font-serif text-2xl italic">
                {catalog.allergensHeading}
              </h3>
              <p className="text-foreground/80 font-barlow mt-4 text-sm leading-relaxed font-light">
                {catalog.dietaryNote}
              </p>
              <p className="text-muted-foreground font-barlow mt-3 text-xs leading-relaxed font-light">
                {catalog.allergensBody}
              </p>
              <p className="text-foreground/75 font-barlow mt-3 text-xs leading-relaxed font-light">
                {catalog.pricePolicyNote}
              </p>
            </div>

            <div>
              <h3 className="font-serif text-2xl italic">
                {catalog.paymentsHeading}
              </h3>
              <ul className="font-barlow mt-4 flex flex-col gap-1.5 text-sm font-light">
                {catalog.paymentsItems.map((item) => (
                  <li key={item} className="text-foreground/80">
                    · {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </Section>
    </div>
  );
};
