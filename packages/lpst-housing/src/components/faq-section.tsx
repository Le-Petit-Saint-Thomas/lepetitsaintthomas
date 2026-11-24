'use client';

import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { getContent } from '@/content';

// Accordion expansion easing — a custom curve tuned for height-animation
// (gentle slow-start, smooth deceleration as the drawer settles open).
const ACCORDION_EASE = [0.04, 0.62, 0.23, 0.98] as const;
const ICON_EASE = [0.65, 0, 0.35, 1] as const;

/**
 * PlusMinusIcon — morphs between a + and a − by collapsing the vertical line
 * via scaleY. The horizontal line stays put. Smoother than a 45° rotate
 * (which produces an X) and matches the bundle's framer "switch icon" pattern.
 */
const PlusMinusIcon = ({ open }: { open: boolean }) => (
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
        transition={{ duration: 0.35, ease: ICON_EASE }}
        style={{ transformOrigin: '12px 12px' }}
      />
    </svg>
  </span>
);

export const FAQSection = () => {
  const content = getContent(useLocale());
  const t = useTranslations('faq');
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  return (
    <section className="bg-cream relative z-[2] flex w-full flex-col items-center px-[14px] md:px-[50px]">
      <header className="flex w-full max-w-[1340px] flex-col items-start gap-[14px] md:gap-[20px]">
        <MotionH2 align="left">{t('heading')}</MotionH2>
        <AnimatedFadeUp
          as="p"
          delay={0.24}
          className="text-ink max-w-[600px] font-sans text-[14px] leading-[19.6px] tracking-[-0.04em] md:text-[14px] md:leading-[20px] lg:text-[16px] lg:leading-[22.4px]"
        >
          {t('subheading')}
        </AnimatedFadeUp>
      </header>

      <LayoutGroup>
        <div className="mt-10 flex w-full max-w-[1340px] flex-col gap-6 md:mt-[60px] lg:mt-[100px]">
          {content.faqs.map((item, i) => {
            const open = openIdx === i;

            return (
              <AnimatedFadeUp
                key={item.q}
                className="after:bg-ink/15 relative after:pointer-events-none after:absolute after:right-0 after:bottom-0 after:left-0 after:h-px after:content-['']"
                delay={i * 0.04}
              >
                <motion.div
                  layout="position"
                  transition={{ duration: 0.5, ease: ACCORDION_EASE }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenIdx(open ? null : i)}
                    aria-expanded={open}
                    className="hover:bg-cream-2/40 flex w-full items-center justify-between gap-6 pt-0 pb-6 text-left transition-colors md:pt-0 md:pb-6"
                  >
                    <span className="text-ink font-serif text-[24px] leading-[24px] md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                      {item.q}
                    </span>
                    <PlusMinusIcon open={open} />
                  </button>

                  <AnimatePresence initial={false}>
                    {open ? (
                      <motion.div
                        key="content"
                        initial="collapsed"
                        animate="open"
                        exit="collapsed"
                        variants={{
                          collapsed: {
                            height: 0,
                            opacity: 0,
                            transition: {
                              height: { duration: 0.45, ease: ACCORDION_EASE },
                              opacity: { duration: 0.2, ease: ACCORDION_EASE },
                            },
                          },
                          open: {
                            height: 'auto',
                            opacity: 1,
                            transition: {
                              height: { duration: 0.5, ease: ACCORDION_EASE },
                              opacity: {
                                delay: 0.08,
                                duration: 0.4,
                                ease: ACCORDION_EASE,
                              },
                            },
                          },
                        }}
                        style={{ overflow: 'hidden' }}
                      >
                        <p className="text-ink/75 max-w-[68ch] pb-6 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:pb-8 lg:text-[16px] lg:leading-[22.4px]">
                          {item.a}
                        </p>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.div>
              </AnimatedFadeUp>
            );
          })}
        </div>
      </LayoutGroup>
    </section>
  );
};
