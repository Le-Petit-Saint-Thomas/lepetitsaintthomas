"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { StarMarkIcon } from "@/components/icons";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { cn } from "@/lib/utils";
import { useLocale } from "next-intl";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

const EASE = [0.16, 1, 0.3, 1] as const;

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

const itemVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 1.5, ease: EASE } },
};

export function Footer() {
  const content = getContent(useLocale() as Locale);
  return (
    <footer className="relative z-[2] flex w-full flex-col gap-[40px] bg-ink px-[14px] pt-[60px] pb-[30px] text-cream md:gap-[60px] md:px-[50px] lg:gap-[100px] lg:pt-[100px]">
      <motion.div
        className="flex w-full flex-col items-center gap-[10px] text-center"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={containerVariants}
      >
        <motion.div className="flex flex-col items-center gap-[10px]" variants={itemVariants}>
          <StarMarkIcon className="h-[26px] w-[33px] text-cream md:h-[40px] md:w-[50px]" />
          <h2 className="font-serif text-[40px] font-normal leading-[36px] text-cream md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
            Bellevoire
          </h2>
        </motion.div>
        <motion.h5
          className="w-[350px] max-w-full font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-cream-3 md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]"
          variants={itemVariants}
        >
          Bellevoire is a collection of elegant Parisian retreats
        </motion.h5>
      </motion.div>

      <motion.div
        className="flex w-full flex-col gap-[30px]"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={containerVariants}
      >
        {/*
          Mobile (<810): 2-col grid, reordered Sitemap+Socials row 1, Contact span row 2, Hotels span row 3.
          Tablet (810-1199): 2-col grid in natural DOM order — Contact|Hotels row 1, Sitemap|Socials row 2.
          Desktop (≥1200): single row of 4 cols [1fr 268 268 268], left-aligned.
        */}
        <div className="grid w-full grid-cols-2 items-start gap-x-0 gap-y-[50px] py-[30px] md:py-[50px] lg:grid-cols-[1fr_268px_268px_268px] lg:gap-y-0">
          <FooterColumn label="CONTACT" className="order-3 col-span-2 md:order-1 md:col-span-1">
            <h5 className="w-[220px] max-w-full text-center font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-cream md:text-[22px] md:leading-[24.2px] lg:text-left lg:text-[28px] lg:leading-[30.8px]">
              {content.contact.address}
            </h5>
            <div className="mt-0 flex flex-col items-center gap-[14px] md:mt-[16px] lg:items-start">
              <a
                href={content.contact.emailHref}
                className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{content.contact.email}</MxpSlideUnderline>
              </a>
              <a
                href={content.contact.phoneHref}
                className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
              </a>
            </div>
          </FooterColumn>

          <FooterColumn label="HOTELS" className="order-4 col-span-2 md:order-2 md:col-span-1">
            {content.housings.map((h) => (
              <Link
                key={h.slug}
                href={h.href}
                className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{h.name.replace("Bellevoire ", "")}</MxpSlideUnderline>
              </Link>
            ))}
          </FooterColumn>

          <FooterColumn label="SITEMAP" className="order-1 md:order-3">
            {content.sitemapLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="inline-block w-fit font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-cream transition-opacity duration-300 hover:opacity-70 md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]"
              >
                {l.label}
              </Link>
            ))}
          </FooterColumn>

          <FooterColumn label="SOCIALS" className="order-2 md:order-4">
            {content.socialLinks.map((l) => (
              <a
                key={l.label}
                href={l.href}
                target={l.external ? "_blank" : undefined}
                rel={l.external ? "noopener noreferrer" : undefined}
                className="inline-block w-fit font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-cream transition-opacity duration-300 hover:opacity-70 md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]"
              >
                {l.label}
              </a>
            ))}
          </FooterColumn>
        </div>

        {/*
          Mobile (<810): Terms/Privacy stacked above © text — flex-col-reverse, centered.
          Tablet (810-1199): grid-cols-2 — © text in left half (left-aligned), Terms+Privacy centered in right half.
          Desktop (≥1200): grid-cols-[1fr_536px] — © takes left ~804px, Terms+Privacy left-aligned in right 536px col (so Terms aligns under SITEMAP).
        */}
        <motion.div
          className="flex flex-col-reverse items-center justify-center gap-[20px] md:grid md:grid-cols-2 md:gap-0 lg:grid-cols-[1fr_536px]"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 1.5, ease: EASE }}
        >
          <p className="w-full text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-cream-3 md:text-left lg:text-[16px] lg:leading-[22.4px]">© 2025 All rights reserved.</p>
          <div className="flex items-center justify-center gap-[20px] md:gap-x-[30px] md:gap-y-[14px] lg:justify-start">
            <Link
              href="/terms-conditions"
              className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>Terms &amp; Conditions</MxpSlideUnderline>
            </Link>
            <Link
              href="/privacy-policy"
              className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>Privacy Policy</MxpSlideUnderline>
            </Link>
          </div>
        </motion.div>
      </motion.div>
    </footer>
  );
}

function FooterColumn({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      className={cn(
        "flex flex-col items-center gap-[14px] text-center md:gap-[30px] lg:items-start lg:text-left",
        className,
      )}
      variants={itemVariants}
    >
      <h3 className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream-4 lg:text-[16px] lg:leading-[16px]">
        {label}
      </h3>
      <div className="flex flex-col items-center gap-[14px] lg:items-start">{children}</div>
    </motion.div>
  );
}
