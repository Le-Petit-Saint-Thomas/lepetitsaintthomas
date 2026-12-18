import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import type { CSSProperties } from 'react';
import { useState } from 'react';

export interface FaqItem {
  readonly a: string;
  readonly q: string;
}

type RevealStyle = CSSProperties & {
  readonly '--reveal-delay'?: string;
};

const ACCORDION_EASE = [0.04, 0.62, 0.23, 0.98] as const;
const ICON_EASE = [0.65, 0, 0.35, 1] as const;

const PlusMinusIcon = ({
  open,
  reduce,
}: {
  readonly open: boolean;
  readonly reduce: boolean;
}) => (
  <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center">
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="square"
      className="h-5 w-5"
    >
      <line x1="3" y1="12" x2="21" y2="12" />
      <motion.line
        x1="12"
        y1="3"
        x2="12"
        y2="21"
        initial={false}
        animate={{ scaleY: open ? 0 : 1 }}
        transition={{ duration: reduce ? 0 : 0.35, ease: ICON_EASE }}
        style={{ transformOrigin: '12px 12px' }}
      />
    </svg>
  </span>
);

export const FaqAccordion = ({
  items,
}: {
  readonly items: readonly FaqItem[];
}) => {
  const reduce = useReducedMotion() === true;
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [closingIndices, setClosingIndices] = useState<ReadonlySet<number>>(
    () => new Set()
  );

  const handleToggle = (index: number) => {
    const previous = openIdx;
    const next = previous === index ? null : index;

    setOpenIdx(next);

    if (!reduce) {
      setClosingIndices((current) => {
        const updated = new Set(current);

        if (previous !== null && previous !== next) {
          updated.add(previous);
        }

        if (next !== null) {
          updated.delete(next);
        }

        return updated;
      });
    }
  };

  const handlePanelAnimationComplete = (index: number) => {
    if (openIdx === index) {
      return;
    }

    setClosingIndices((current) => {
      if (!current.has(index)) {
        return current;
      }

      const updated = new Set(current);
      updated.delete(index);

      return updated;
    });
  };

  return (
    <LayoutGroup>
      <div className="mt-10 flex w-full max-w-[1340px] flex-col gap-6 md:mt-[60px] lg:mt-[100px]">
        {items.map((item, index) => {
          const isOpen = openIdx === index;
          const isDetailsOpen =
            isOpen || (!reduce && closingIndices.has(index));
          const revealStyle: RevealStyle = {
            '--reveal-delay': `${(index * 0.04).toFixed(2)}s`,
          };

          return (
            <div
              key={item.q}
              data-reveal="fade"
              style={revealStyle}
              className="after:bg-ink/15 relative after:pointer-events-none after:absolute after:right-0 after:bottom-0 after:left-0 after:h-px after:content-['']"
            >
              <motion.div
                layout={reduce ? false : 'position'}
                transition={{ duration: 0.5, ease: ACCORDION_EASE }}
              >
                <details open={isDetailsOpen}>
                  <summary
                    onClick={(event) => {
                      event.preventDefault();
                      handleToggle(index);
                    }}
                    aria-expanded={isOpen}
                    className="hover:bg-cream-2/40 flex w-full cursor-pointer list-none items-center justify-between gap-6 pt-0 pb-6 text-left transition-colors md:pt-0 md:pb-6 [&::-webkit-details-marker]:hidden"
                  >
                    <span className="text-ink font-serif text-[24px] leading-[24px] md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                      {item.q}
                    </span>
                    <PlusMinusIcon open={isOpen} reduce={reduce} />
                  </summary>

                  <motion.div
                    data-faq-panel
                    initial={false}
                    animate={isOpen ? 'open' : 'collapsed'}
                    variants={{
                      collapsed: {
                        height: 0,
                        opacity: 0,
                        transition: reduce
                          ? { duration: 0 }
                          : {
                              height: { duration: 0.45, ease: ACCORDION_EASE },
                              opacity: { duration: 0.2, ease: ACCORDION_EASE },
                            },
                      },
                      open: {
                        height: 'auto',
                        opacity: 1,
                        transition: reduce
                          ? { duration: 0 }
                          : {
                              height: { duration: 0.5, ease: ACCORDION_EASE },
                              opacity: {
                                delay: 0.08,
                                duration: 0.4,
                                ease: ACCORDION_EASE,
                              },
                            },
                      },
                    }}
                    onAnimationComplete={() =>
                      handlePanelAnimationComplete(index)
                    }
                    style={{ overflow: 'hidden' }}
                  >
                    <p className="text-ink/75 max-w-[68ch] pb-6 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:pb-8 lg:text-[16px] lg:leading-[22.4px]">
                      {item.a}
                    </p>
                  </motion.div>
                </details>
              </motion.div>
            </div>
          );
        })}
      </div>
    </LayoutGroup>
  );
};
