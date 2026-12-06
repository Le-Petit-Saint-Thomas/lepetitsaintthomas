'use client';

import { motion } from 'framer-motion';
import { cn } from 'lpst-ui/lib/utils';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';

import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { Link } from '@/i18n/navigation';

const EASE = [0.16, 1, 0.3, 1] as const;

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

const itemVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 1.5, ease: EASE } },
};

const FooterColumn = ({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <motion.div
    className={cn(
      'flex flex-col items-center gap-[14px] text-center md:gap-[30px] lg:items-start lg:text-left',
      className
    )}
    variants={itemVariants}
  >
    <h3 className="text-ink/70 font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]">
      {label}
    </h3>
    <div className="flex flex-col items-center gap-[14px] lg:items-start">
      {children}
    </div>
  </motion.div>
);

export const Footer = () => {
  const content = getContent(useLocale());
  const t = useTranslations('footer');

  return (
    <footer className="text-ink relative z-[2] flex w-full flex-col gap-[40px] bg-[#a8c5d6] px-[14px] pt-[60px] pb-[30px] md:gap-[60px] md:px-[50px] lg:gap-[100px] lg:pt-[100px]">
      <motion.div
        className="flex w-full flex-col items-center gap-[10px] text-center"
        initial="hidden"
        whileInView="visible"
        viewport={{ amount: 0.2, once: true }}
        variants={containerVariants}
      >
        <motion.div
          className="flex flex-col items-center gap-[10px]"
          variants={itemVariants}
        >
          <Image
            src="/logos/logo-ink.svg"
            alt="Le Clos du Petit Saint Thomas"
            width={317}
            height={107}
            className="h-[40px] w-auto md:h-[60px] lg:h-[80px]"
            priority={false}
          />
        </motion.div>
      </motion.div>

      <div className="bg-ink/15 h-px w-full" aria-hidden="true" />

      <motion.div
        className="flex w-full flex-col gap-[30px]"
        initial="hidden"
        whileInView="visible"
        viewport={{ amount: 0.2, once: true }}
        variants={containerVariants}
      >
        {/*
          Mobile (<810): 2-col grid, reordered Sitemap+Socials row 1, Contact span row 2, Hotels span row 3.
          Tablet (810-1199): 2-col grid in natural DOM order — Contact|Hotels row 1, Sitemap|Socials row 2.
          Desktop (≥1200): single row of 4 cols [1fr 268 268 268], left-aligned.
        */}
        <div className="grid w-full grid-cols-2 items-start gap-x-0 gap-y-[50px] py-[30px] md:py-[50px] lg:grid-cols-[1fr_268px_268px_268px] lg:gap-y-0">
          <FooterColumn
            label={t('contact')}
            className="order-3 col-span-2 md:order-1 md:col-span-1"
          >
            <h5 className="text-ink w-[220px] max-w-full text-center font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] md:text-[22px] md:leading-[24.2px] lg:text-left lg:text-[28px] lg:leading-[30.8px]">
              {content.contact.address}
            </h5>
            <div className="mt-0 flex flex-col items-center gap-[14px] md:mt-[16px] lg:items-start">
              <a
                href={content.contact.emailHref}
                className="text-ink inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{content.contact.email}</MxpSlideUnderline>
              </a>
              <a
                href={content.contact.phoneHref}
                className="text-ink inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
              </a>
            </div>
          </FooterColumn>

          <FooterColumn
            label={t('housings')}
            className="order-4 col-span-2 md:order-2 md:col-span-1"
          >
            {content.housings.map((h) => (
              <Link
                key={h.slug}
                href={h.href}
                className="text-ink inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{h.footerName ?? h.name}</MxpSlideUnderline>
              </Link>
            ))}
          </FooterColumn>

          <FooterColumn label={t('sitemap')} className="order-1 md:order-3">
            {content.sitemapLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-ink inline-block w-fit font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] transition-opacity duration-300 hover:opacity-70 md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]"
              >
                {l.label}
              </Link>
            ))}
          </FooterColumn>

          <FooterColumn label={t('socials')} className="order-2 md:order-4">
            {content.socialLinks.map((l) => (
              <a
                key={l.label}
                href={l.href}
                target={l.external ? '_blank' : undefined}
                rel={l.external ? 'noopener noreferrer' : undefined}
                className="text-ink inline-block w-fit font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] transition-opacity duration-300 hover:opacity-70 md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]"
              >
                {l.label}
              </a>
            ))}
          </FooterColumn>
        </div>

        <div className="bg-ink/15 h-px w-full" aria-hidden="true" />

        <nav
          aria-label="Guides"
          className="flex flex-wrap items-center justify-center gap-x-[28px] gap-y-[10px] py-[4px] lg:justify-start"
        >
          <Link
            href="/sejour-gastronomique-vendee"
            className="text-ink inline-block font-sans text-[12px] leading-[14px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{t('guideSynergy')}</MxpSlideUnderline>
          </Link>
          <Link
            href="/grand-gite-groupe-vendee"
            className="text-ink inline-block font-sans text-[12px] leading-[14px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{t('guideGroup')}</MxpSlideUnderline>
          </Link>
          <Link
            href="/gite-sauna-bain-nordique-vendee"
            className="text-ink inline-block font-sans text-[12px] leading-[14px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{t('guideWellness')}</MxpSlideUnderline>
          </Link>
          <Link
            href="/seminaire-privatisation-vendee"
            className="text-ink inline-block font-sans text-[12px] leading-[14px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{t('guideSeminar')}</MxpSlideUnderline>
          </Link>
          <Link
            href="/gite-proche-noirmoutier-plages"
            className="text-ink inline-block font-sans text-[12px] leading-[14px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
          >
            <MxpSlideUnderline>{t('guideNoirmoutier')}</MxpSlideUnderline>
          </Link>
        </nav>

        <div className="bg-ink/15 h-px w-full" aria-hidden="true" />

        {/*
          Mobile (<810): Terms/Privacy stacked above © text — flex-col-reverse, centered.
          Tablet (810-1199): grid-cols-2 — © text in left half (left-aligned), Terms+Privacy centered in right half.
          Desktop (≥1200): grid-cols-[1fr_536px] — © takes left ~804px, Terms+Privacy left-aligned in right 536px col (so Terms aligns under SITEMAP).
        */}
        <motion.div
          className="flex flex-col-reverse items-center justify-center gap-[20px] md:grid md:grid-cols-2 md:gap-0 lg:grid-cols-[1fr_536px]"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ amount: 0.5, once: true }}
          transition={{ duration: 1.5, ease: EASE }}
        >
          <p className="text-ink/70 w-full text-center font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:text-left lg:text-[16px] lg:leading-[22.4px]">
            {t('rights')}
          </p>
          <div className="flex items-center justify-center gap-[20px] md:gap-x-[30px] md:gap-y-[14px] lg:justify-start">
            <Link
              href="/terms-conditions"
              className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>{t('terms')}</MxpSlideUnderline>
            </Link>
            <Link
              href="/privacy-policy"
              className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>{t('privacy')}</MxpSlideUnderline>
            </Link>
            <button
              type="button"
              data-cc="show-preferencesModal"
              className="text-ink inline-block cursor-pointer font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>{t('manageCookies')}</MxpSlideUnderline>
            </button>
          </div>
        </motion.div>
      </motion.div>
    </footer>
  );
};
