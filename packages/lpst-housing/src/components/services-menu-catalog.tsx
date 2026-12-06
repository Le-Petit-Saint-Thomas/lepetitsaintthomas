import { MotionH2 } from '@/components/motion/motion-h-2';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getServicesMenuData } from '@/content/commercial';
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
 * Bellevoire-native hairline accordion transcribing all 6 printed à-la-carte
 * service menus (/photos/services/menus/*.webp). Matches FAQSection's exact
 * Instrument Serif + hairline + plus/minus aesthetic using native <details> so
 * the page remains museum-clean while 100% of dishes, partners, and prices stay
 * crawlable in raw SSR HTML without JavaScript.
 */
export const ServicesMenuCatalog = ({ locale }: { locale: string }) => {
  const catalog = getServicesMenuData(locale);

  return (
    <section className="bg-cream relative z-[2] w-full px-[14px] pb-[70px] md:px-[50px] md:pb-[100px]">
      <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[36px] md:gap-[56px]">
        <header className="flex max-w-[720px] flex-col gap-[14px]">
          <p className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
            {catalog.eyebrow}
          </p>
          <MotionH2 align="left">{catalog.heading}</MotionH2>
          <p className="text-ink/80 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
            {catalog.intro}
          </p>
        </header>

        <div className="border-ink/15 divide-ink/15 divide-y border-t border-b">
          {catalog.categories.map((category) => (
            <details
              key={category.id}
              id={category.id}
              className="group py-[22px] md:py-[28px]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left [&::-webkit-details-marker]:hidden">
                <div className="flex flex-col gap-[4px] md:flex-row md:items-baseline md:gap-[20px]">
                  <span className="text-cream-4 font-sans text-[12px] font-semibold tracking-[0.06em] uppercase">
                    {category.number}
                  </span>
                  <span className="text-ink font-serif text-[26px] leading-[1.08] font-normal md:text-[34px] lg:text-[40px]">
                    {category.title}
                  </span>
                  <span className="text-cream-4 hidden font-sans text-[13px] font-normal tracking-[-0.03em] md:inline">
                    {category.provider}
                  </span>
                </div>
                <PlusMinusIcon />
              </summary>

              <div className="mt-[24px] flex flex-col gap-[28px] pb-[8px]">
                <p className="text-ink/80 max-w-[680px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {category.intro}
                </p>

                <div
                  className={
                    category.groups.length === 1
                      ? 'grid grid-cols-1 gap-[32px]'
                      : 'grid grid-cols-1 gap-x-[56px] gap-y-[32px] lg:grid-cols-2'
                  }
                >
                  {category.groups.map((group) => (
                    <div
                      key={group.title}
                      className="border-ink/15 flex flex-col gap-[16px] border-t pt-[18px]"
                    >
                      <div>
                        <h3 className="text-ink font-serif text-[22px] leading-[1.15] font-normal md:text-[26px]">
                          {group.title}
                        </h3>
                        {group.subtitle ? (
                          <p className="text-cream-4 mt-[4px] font-sans text-[13px] leading-[18px] tracking-[-0.02em]">
                            {group.subtitle}
                          </p>
                        ) : null}
                      </div>

                      <ul className="divide-ink/10 flex flex-col divide-y">
                        {group.items.map((item) => (
                          <li
                            key={item.name}
                            className="flex items-baseline justify-between gap-[16px] py-[10px] first:pt-0"
                          >
                            <div className="flex flex-col gap-[2px]">
                              <p className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.03em] lg:text-[15px]">
                                {item.name}
                              </p>
                              {item.detail ? (
                                <p className="text-cream-4 font-sans text-[13px] leading-[18px] tracking-[-0.02em]">
                                  {item.detail}
                                </p>
                              ) : null}
                            </div>
                            <span className="text-ink shrink-0 font-serif text-[18px] leading-[1.1] font-normal">
                              {item.priceLabel}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <p className="text-cream-4 font-sans text-[13px] leading-[18.2px] tracking-[-0.02em]">
                  {category.contactNote}
                </p>
              </div>
            </details>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-[36px] gap-y-[12px]">
          <Link
            href="/book"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>{catalog.bookCta}</MxpSlideUnderline>
          </Link>
          <Link
            href="/contact"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>{catalog.contactCta}</MxpSlideUnderline>
          </Link>
        </div>
      </div>
    </section>
  );
};
