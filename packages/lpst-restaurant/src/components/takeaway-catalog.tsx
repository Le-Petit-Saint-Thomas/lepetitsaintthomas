import { MotionH2 } from '@/components/motion/motion-h-2';
import { Eyebrow, Section } from '@/components/section';
import { getTakeawayMenuData } from '@/content/menus';
import { Link } from '@/i18n/navigation';

const primaryBtn =
  'inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary';

const outlineBtn =
  'inline-flex items-center justify-center border border-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary transition-colors duration-300 hover:bg-primary hover:text-white';

/**
 * Server-rendered printed-carte typography for the takeaway menu (year-round
 * individual gourmet cocottes + seasonal holiday selection). Sits alongside
 * TakeawayViewer with Pause Graphique's airy hairline grammar and zero boxes.
 */
export const TakeawayCatalog = ({ locale }: { locale: string }) => {
  const catalog = getTakeawayMenuData(locale);

  return (
    <div className="text-foreground">
      {/* Intro & numbered steps matching /offer's editorial numbered list */}
      <Section tinted>
        <div className="mx-auto max-w-5xl">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
            <Eyebrow>{catalog.introEyebrow}</Eyebrow>
            <MotionH2>{catalog.introHeading}</MotionH2>
            <p className="text-foreground/80 font-barlow text-[15px] leading-relaxed font-light">
              {catalog.introBody}
            </p>
          </div>

          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {catalog.howToOrderSteps.map((step, index) => (
              <li
                key={step.title}
                className="border-border flex flex-col gap-3 border-t pt-6"
              >
                <span className="text-primary font-serif text-3xl leading-none italic">
                  {index + 1}
                </span>
                <h3 className="font-serif text-xl italic">{step.title}</h3>
                <p className="text-foreground/80 font-barlow text-sm leading-relaxed font-light">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {/* Year-round takeaway — open hairline carte */}
      <Section>
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col items-center gap-3 text-center">
            <Eyebrow>{catalog.regularEyebrow}</Eyebrow>
            <MotionH2>{catalog.regularHeading}</MotionH2>
          </div>

          <div className="mt-14 grid gap-x-14 gap-y-12 md:grid-cols-3">
            {catalog.regularSections.map((section) => (
              <div key={section.name} className="border-border border-t pt-7">
                <h3 className="text-primary font-serif text-2xl italic">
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

      {/* Festive holiday takeaway */}
      <Section tinted>
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col items-center gap-3 text-center">
            <Eyebrow>{catalog.festiveEyebrow}</Eyebrow>
            <MotionH2>{catalog.festiveHeading}</MotionH2>
            <p className="text-foreground/80 font-barlow max-w-2xl text-[15px] leading-relaxed font-light">
              {catalog.festiveNote}
            </p>
          </div>

          <div className="mt-14 grid gap-x-14 gap-y-12 md:grid-cols-2">
            {catalog.festiveSections.map((section) => (
              <div key={section.name} className="border-border border-t pt-7">
                <h3 className="text-primary font-serif text-2xl italic">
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

          <p className="text-muted-foreground font-barlow mx-auto mt-10 max-w-2xl text-center text-xs leading-relaxed font-light">
            {catalog.dietaryNote}
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/booking" className={primaryBtn}>
              {catalog.bookingCta}
            </Link>
            <Link href="/menu" className={outlineBtn}>
              {catalog.menuLinkCta}
            </Link>
          </div>
        </div>
      </Section>
    </div>
  );
};
