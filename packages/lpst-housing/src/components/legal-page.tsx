'use client';

import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';

export type LegalBlock =
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'link'; href: string; linkText: string; text?: string };

export interface LegalSection {
  title: string;
  blocks: LegalBlock[];
}

const EASE = [0.16, 1, 0.3, 1] as const;

const fadeUp = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 1.5, ease: EASE } },
};

const bodyType =
  'font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]';

const Body = ({ block }: { block: LegalBlock }) => {
  if (block.kind === 'ul') {
    return (
      <ul
        className={`marker:text-ink list-disc space-y-[8px] pl-[26px] ${bodyType}`}
      >
        {block.items.map((it) => (
          <li key={it}>{it}</li>
        ))}
      </ul>
    );
  }

  if (block.kind === 'link') {
    return (
      <p className={bodyType}>
        {block.text ? `${block.text} ` : ''}
        <Link
          href={block.href}
          className="underline underline-offset-2 transition-opacity duration-300 hover:opacity-70"
        >
          {block.linkText}
        </Link>
      </p>
    );
  }

  return <p className={bodyType}>{block.text}</p>;
};

export const LegalPage = ({
  title,
  lastUpdate,
  intro,
  sections,
}: {
  title: string;
  lastUpdate?: string;
  intro?: string;
  sections: LegalSection[];
}) => {
  const t = useTranslations('legal');

  const introParagraphs = (intro ?? '')
    .split('\n\n')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <main className="bg-cream relative w-full pt-[120px] md:pt-[160px] lg:pt-[200px]">
      <section className="mx-auto flex w-full max-w-[800px] flex-col gap-[60px] px-[14px] pb-[120px] md:px-0 md:pb-[160px] lg:pb-[200px]">
        <motion.header
          className="flex flex-col gap-[20px]"
          initial="hidden"
          whileInView="visible"
          viewport={{ amount: 0.3, once: true }}
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.08 } },
          }}
        >
          <motion.h1
            variants={fadeUp}
            className="text-ink font-serif text-[48px] leading-[48px] font-normal md:text-[72px] md:leading-[68px] lg:text-[90px] lg:leading-[84px]"
          >
            {title}
          </motion.h1>
          {lastUpdate ? (
            <motion.div
              variants={fadeUp}
              className="text-ink flex flex-row gap-[5px] font-sans text-[14px] leading-[16.8px] font-medium tracking-[-0.04em] md:text-[16px] md:leading-[19.2px]"
            >
              <span>{t('lastUpdate')}</span>
              <span>{lastUpdate}</span>
            </motion.div>
          ) : null}
          {introParagraphs.map((p, i) => (
            <motion.p key={i} variants={fadeUp} className={bodyType}>
              {p}
            </motion.p>
          ))}
        </motion.header>

        <div className="flex flex-col gap-[40px]">
          {sections.map((s) => (
            <motion.article
              key={s.title}
              className="flex flex-col gap-[14px]"
              initial="hidden"
              whileInView="visible"
              viewport={{ amount: 0.2, once: true }}
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.06 } },
              }}
            >
              <motion.h2
                variants={fadeUp}
                className="text-ink font-serif text-[24px] leading-[26px] font-normal tracking-[-0.02em] md:text-[28px] md:leading-[30px] lg:text-[32px] lg:leading-[34px]"
              >
                {s.title}
              </motion.h2>
              {s.blocks.map((b, i) => (
                <motion.div key={i} variants={fadeUp}>
                  <Body block={b} />
                </motion.div>
              ))}
            </motion.article>
          ))}
        </div>
      </section>
    </main>
  );
};
