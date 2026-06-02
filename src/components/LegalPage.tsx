"use client";

import { motion } from "framer-motion";

export type LegalBlock =
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] };

export type LegalSection = { title: string; blocks: LegalBlock[] };

const EASE = [0.16, 1, 0.3, 1] as const;

const fadeUp = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 1.5, ease: EASE } },
};

const bodyType =
  "font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]";

function Body({ block }: { block: LegalBlock }) {
  if (block.kind === "ul") {
    return (
      <ul className={`list-disc space-y-[8px] pl-[26px] marker:text-ink ${bodyType}`}>
        {block.items.map((it) => (
          <li key={it}>{it}</li>
        ))}
      </ul>
    );
  }
  return <p className={bodyType}>{block.text}</p>;
}

export function LegalPage({
  title,
  lastUpdate,
  intro,
  sections,
}: {
  title: string;
  lastUpdate: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <main className="relative w-full bg-cream pt-[120px] md:pt-[160px] lg:pt-[200px]">
      <section className="mx-auto flex w-full max-w-[800px] flex-col gap-[60px] px-[14px] pb-[120px] md:px-0 md:pb-[160px] lg:pb-[200px]">
        <motion.header
          className="flex flex-col gap-[20px]"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }}
        >
          <motion.h1
            variants={fadeUp}
            className="font-serif text-[64px] font-normal leading-[57.6px] text-ink md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]"
          >
            {title}
          </motion.h1>
          <motion.div
            variants={fadeUp}
            className="flex flex-row gap-[5px] font-sans text-[14px] font-medium leading-[16.8px] tracking-[-0.04em] text-ink md:text-[18px] md:leading-[21.6px] lg:text-[20px] lg:leading-[24px]"
          >
            <span>Last Update:</span>
            <span>{lastUpdate}</span>
          </motion.div>
          <motion.p variants={fadeUp} className={bodyType}>
            {intro}
          </motion.p>
        </motion.header>

        <div className="flex flex-col gap-[50px]">
          {sections.map((s) => (
            <motion.article
              key={s.title}
              className="flex flex-col gap-[18px]"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.06 } } }}
            >
              <motion.h3
                variants={fadeUp}
                className="font-serif text-[32px] font-normal leading-[32px] tracking-[-0.04em] text-ink md:text-[48px] md:leading-[48px] lg:text-[60px] lg:leading-[60px]"
              >
                {s.title}
              </motion.h3>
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
}
