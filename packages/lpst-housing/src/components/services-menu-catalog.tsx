import { MxpSlideUnderline } from '@/components/slide-underline';
import { getServicesMenuData } from '@/content/commercial';
import { Link } from '@/i18n/navigation';

/**
 * Server-rendered full-text transcription of all 6 printed à-la-carte service
 * menus (breakfast baskets, aperitifs/cocottes/organic plancha/desserts,
 * cellar wines & cocktails, wine tasting, fitness coaching, in-home massage).
 * Keeps ServicesHorizontalScroller and its visual menu popups intact while
 * making every service, dish, and price crawlable in raw HTML without JS.
 */
export const ServicesMenuCatalog = ({ locale }: { locale: string }) => {
  const catalog = getServicesMenuData(locale);

  return (
    <section className="bg-cream relative z-[2] w-full px-[14px] pb-[70px] md:px-[50px] md:pb-[100px]">
      <div className="border-ink/15 mx-auto flex w-full max-w-[1340px] flex-col gap-[48px] border-t pt-[50px] md:gap-[70px] md:pt-[80px]">
        <header className="flex max-w-[780px] flex-col gap-[14px]">
          <p className="text-ink/60 font-sans text-[12px] font-semibold tracking-[0.14em] uppercase">
            {catalog.eyebrow}
          </p>
          <h2 className="text-ink font-serif text-[32px] leading-[1.05] font-normal md:text-[52px]">
            {catalog.heading}
          </h2>
          <p className="text-ink/80 font-sans text-[14px] leading-[21px] tracking-[-0.02em] lg:text-[16px] lg:leading-[24px]">
            {catalog.intro}
          </p>
        </header>

        <div className="flex flex-col gap-[48px] md:gap-[64px]">
          {catalog.categories.map((category) => (
            <article
              key={category.id}
              id={category.id}
              className="border-ink/15 flex flex-col gap-[24px] border-t pt-[32px]"
            >
              <div className="flex flex-col justify-between gap-[12px] md:flex-row md:items-end">
                <div className="flex flex-col gap-[6px]">
                  <p className="text-ink/55 font-sans text-[12px] font-semibold tracking-[0.12em] uppercase">
                    {category.number} · {category.provider}
                  </p>
                  <h3 className="text-ink font-serif text-[28px] leading-[1.08] font-normal md:text-[40px]">
                    {category.title}
                  </h3>
                </div>
              </div>

              <p className="text-ink/80 max-w-[780px] font-sans text-[14px] leading-[21px] tracking-[-0.02em] lg:text-[16px] lg:leading-[24px]">
                {category.intro}
              </p>

              <div
                className={
                  category.groups.length === 1
                    ? 'grid grid-cols-1 gap-[24px]'
                    : 'grid grid-cols-1 gap-[24px] lg:grid-cols-2'
                }
              >
                {category.groups.map((group) => (
                  <div
                    key={group.title}
                    className="border-ink/15 flex flex-col gap-[16px] border p-[20px] md:p-[28px]"
                  >
                    <div className="border-ink/15 border-b pb-[12px]">
                      <h4 className="text-ink font-serif text-[22px] leading-[1.15] font-normal md:text-[26px]">
                        {group.title}
                      </h4>
                      {group.subtitle ? (
                        <p className="text-ink/65 mt-[4px] font-sans text-[13px] leading-[18px]">
                          {group.subtitle}
                        </p>
                      ) : null}
                    </div>

                    <ul className="flex flex-col gap-[14px]">
                      {group.items.map((item) => (
                        <li
                          key={item.name}
                          className="flex items-start justify-between gap-[16px]"
                        >
                          <div className="flex flex-col gap-[3px]">
                            <p className="text-ink font-sans text-[14px] leading-[20px] font-medium lg:text-[15px]">
                              {item.name}
                            </p>
                            {item.detail ? (
                              <p className="text-ink/75 font-sans text-[13px] leading-[19px] tracking-[-0.01em] lg:text-[14px]">
                                {item.detail}
                              </p>
                            ) : null}
                          </div>
                          <span className="text-ink shrink-0 font-sans text-[14px] leading-[20px] font-semibold">
                            {item.priceLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <p className="text-ink/70 font-sans text-[13px] leading-[19px] tracking-[-0.01em]">
                {category.contactNote}
              </p>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-[32px] gap-y-[12px] pt-[8px]">
          <Link
            href="/book"
            className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[16px]"
          >
            <MxpSlideUnderline>{catalog.bookCta}</MxpSlideUnderline>
          </Link>
          <Link
            href="/contact"
            className="text-ink inline-block font-sans text-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[16px]"
          >
            <MxpSlideUnderline>{catalog.contactCta}</MxpSlideUnderline>
          </Link>
        </div>
      </div>
    </section>
  );
};
