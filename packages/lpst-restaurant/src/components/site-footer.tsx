'use client';

import { motion } from 'framer-motion';
import { cn } from 'lpst-ui/lib/utils';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import * as CookieConsent from 'vanilla-cookieconsent';

import {
  FacebookIcon,
  InstagramIcon,
  TripadvisorIcon,
} from '@/components/icons';
import { NewsletterSignup } from '@/components/newsletter-signup';
import { Link } from '@/i18n/navigation';

const EASE = [0.16, 1, 0.3, 1] as const;

const container = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

const item = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, transition: { duration: 0.8, ease: EASE }, y: 0 },
};

const SOCIALS = [
  {
    Icon: FacebookIcon,
    href: 'https://www.facebook.com/LePetitSaintThomas/',
    label: 'Facebook',
  },
  {
    Icon: InstagramIcon,
    href: 'https://www.instagram.com/lepetitsaintthomas/',
    label: 'Instagram',
  },
  {
    Icon: TripadvisorIcon,
    href: 'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
    label: 'Tripadvisor',
  },
];

// Slide-underline link (editorial hover), cream on hover (sage footer ground).
const link =
  'relative inline-block w-fit transition-colors duration-300 hover:text-cream after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-cream after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100';

const ColumnLabel = ({ children }: { children: React.ReactNode }) => (
  <h3 className="font-barlow text-cream/65 text-[11px] font-semibold tracking-[0.22em] uppercase">
    {children}
  </h3>
);

const Column = ({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <motion.div variants={item} className={cn('flex flex-col gap-5', className)}>
    <ColumnLabel>{label}</ColumnLabel>
    {children}
  </motion.div>
);

export const SiteFooter = () => {
  const t = useTranslations('footer');
  const tn = useTranslations('newsletter');

  return (
    <footer className="bg-sage font-barlow text-cream flex min-h-dvh min-h-svh flex-col md:block md:min-h-0">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col px-5 md:block md:px-10">
        {/* Main block — vertically centered on mobile, natural flow on desktop */}
        <div className="flex flex-1 flex-col justify-center md:contents">
          {/* Wordmark */}
          <div className="flex justify-center pt-16 pb-12 md:pt-20 md:pb-14">
            <Image
              src="/logos/logo-large-white.svg"
              alt="Le Petit Saint Thomas"
              width={600}
              height={156}
              className="h-auto w-[min(260px,68vw)]"
            />
          </div>

          <div className="bg-cream/25 h-px w-full" aria-hidden />

          {/* Columns */}
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ amount: 0.2, once: true }}
            variants={container}
            className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12"
          >
            {/* Contact */}
            <Column label={t('findUs')}>
              <address className="text-cream/90 text-sm leading-relaxed font-light not-italic">
                {t('addressLine1')}
                <br />
                {t('addressLine2')}
              </address>
              <div className="text-cream/90 flex flex-col gap-2 text-sm font-light">
                <a href="tel:+33251490599" className={link}>
                  02 51 49 05 99
                </a>
                <a
                  href="mailto:contact@lepetitsaintthomas.com"
                  className={link}
                >
                  contact@lepetitsaintthomas.com
                </a>
                <a
                  href="mailto:reservationssaintthomas@gmail.com"
                  className={link}
                >
                  reservationssaintthomas@gmail.com
                </a>
              </div>
            </Column>

            {/* Hours */}
            <Column label={t('hours')}>
              <div className="text-cream/90 text-sm leading-relaxed font-light">
                <p className="text-cream font-medium">{t('hoursWedSat')}</p>
                <p>{t('hoursWedSatTime')}</p>
                <p className="text-cream mt-3 font-medium">{t('hoursSun')}</p>
                <p>{t('hoursSunTime')}</p>
              </div>
            </Column>

            {/* Social */}
            <Column label={t('followUs')}>
              <div className="flex items-center gap-3">
                {SOCIALS.map(({ label, href, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="border-cream/20 text-cream hover:border-cream hover:bg-cream hover:text-sage flex size-10 items-center justify-center border transition-colors duration-300"
                  >
                    <Icon />
                  </a>
                ))}
              </div>
            </Column>

            {/* Newsletter */}
            <Column label={t('newsletter')}>
              <p className="text-cream/85 text-sm leading-relaxed font-light">
                {tn('blurb')}
              </p>
              <NewsletterSignup />
            </Column>
          </motion.div>
        </div>

        <div className="bg-cream/25 h-px w-full" aria-hidden />

        {/* Credentials */}
        <div className="flex flex-col items-center justify-between gap-4 py-6 text-center md:flex-row md:text-left">
          <div className="text-cream/75 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs font-light">
            <Link href="/mentions-legales" className={link}>
              {t('legalNotice')}
            </Link>
            <Link href="/cgv" className={link}>
              {t('cgv')}
            </Link>
            <button
              type="button"
              onClick={() => CookieConsent.showPreferences()}
              className={cn(link, 'cursor-pointer border-0 bg-transparent p-0')}
            >
              {t('manageCookies')}
            </button>
            <a
              href="https://pause-graphique.fr/"
              target="_blank"
              rel="noreferrer"
              className={link}
            >
              {t('design')}
            </a>
          </div>
          <p className="text-cream/65 text-xs font-light">
            {t('credit')}{' '}
            <a
              href="https://sarahmoinard.com/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-cream transition-colors"
            >
              Sarah Moinard
            </a>
            ,{' '}
            <a
              href="https://github.com/maximebrmd/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-cream transition-colors"
            >
              Maxime Bourmaud
            </a>
          </p>
        </div>

        <div className="bg-cream/10 h-px w-full" aria-hidden />

        {/* Quiet editorial index */}
        <nav
          aria-label="Guides"
          className="text-cream/45 flex flex-row flex-wrap items-center justify-center gap-x-5 gap-y-1.5 py-6 text-xs font-light md:justify-start"
        >
          <Link
            href="/sejour-gastronomique-vendee"
            className="hover:text-cream/85 transition-colors"
          >
            {t('guideSynergy')}
          </Link>
          <span aria-hidden>·</span>
          <Link
            href="/restaurant-gastronomique-challans"
            className="hover:text-cream/85 transition-colors"
          >
            {t('guideChallans')}
          </Link>
          <span aria-hidden>·</span>
          <Link
            href="/traiteur-mariage-vendee"
            className="hover:text-cream/85 transition-colors"
          >
            {t('guideCatering')}
          </Link>
          <span aria-hidden>·</span>
          <Link
            href="/bon-cadeau-restaurant-vendee"
            className="hover:text-cream/85 transition-colors"
          >
            {t('guideGiftBox')}
          </Link>
          <span aria-hidden>·</span>
          <Link
            href="/restaurant-gastronomique-noirmoutier-nantes"
            className="hover:text-cream/85 transition-colors"
          >
            {t('guideNoirmoutier')}
          </Link>
        </nav>
      </div>
    </footer>
  );
};
