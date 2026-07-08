"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { motion } from "framer-motion";
import * as CookieConsent from "vanilla-cookieconsent";
import { FacebookIcon, InstagramIcon, TripadvisorIcon } from "@/components/icons";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { cn } from "@lpst/shared-ui/utils";

const EASE = [0.16, 1, 0.3, 1] as const;
const container = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE } },
};

const SOCIALS = [
  {
    label: "Facebook",
    href: "https://www.facebook.com/LePetitSaintThomas/",
    Icon: FacebookIcon,
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/lepetitsaintthomas/",
    Icon: InstagramIcon,
  },
  {
    label: "Tripadvisor",
    href: "https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html",
    Icon: TripadvisorIcon,
  },
];

// Slide-underline link (editorial hover), cream on hover (sage footer ground).
const link =
  "relative inline-block w-fit transition-colors duration-300 hover:text-cream after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-cream after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100";

function ColumnLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-barlow text-[11px] font-semibold uppercase tracking-[0.22em] text-cream/65">
      {children}
    </h3>
  );
}

function Column({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div variants={item} className={cn("flex flex-col gap-5", className)}>
      <ColumnLabel>{label}</ColumnLabel>
      {children}
    </motion.div>
  );
}

export function SiteFooter() {
  const t = useTranslations("footer");
  const tn = useTranslations("newsletter");
  return (
    <footer className="flex min-h-svh min-h-dvh flex-col bg-sage font-barlow text-cream md:block md:min-h-0">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col px-5 md:block md:px-10">
        {/* Main block — vertically centered on mobile, natural flow on desktop */}
        <div className="flex flex-1 flex-col justify-center md:contents">
        {/* Wordmark */}
        <div className="flex justify-center pb-12 pt-16 md:pb-14 md:pt-20">
          <Image
            src="/logos/logo-large-white.svg"
            alt="Le Petit Saint Thomas"
            width={600}
            height={156}
            className="h-auto w-[min(260px,68vw)]"
          />
        </div>

        <div className="h-px w-full bg-cream/25" aria-hidden />

        {/* Columns */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={container}
          className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12"
        >
          {/* Contact */}
          <Column label={t("findUs")}>
            <address className="text-sm font-light not-italic leading-relaxed text-cream/90">
              {t("addressLine1")}
              <br />
              {t("addressLine2")}
            </address>
            <div className="flex flex-col gap-2 text-sm font-light text-cream/90">
              <a href="tel:+33251490599" className={link}>
                02 51 49 05 99
              </a>
              <a href="mailto:contact@lepetitsaintthomas.com" className={link}>
                contact@lepetitsaintthomas.com
              </a>
              <a href="mailto:reservationssaintthomas@gmail.com" className={link}>
                reservationssaintthomas@gmail.com
              </a>
            </div>
          </Column>

          {/* Hours */}
          <Column label={t("hours")}>
            <div className="text-sm font-light leading-relaxed text-cream/90">
              <p className="font-medium text-cream">{t("hoursWedSat")}</p>
              <p>{t("hoursWedSatTime")}</p>
              <p className="mt-3 font-medium text-cream">{t("hoursSun")}</p>
              <p>{t("hoursSunTime")}</p>
            </div>
          </Column>

          {/* Social */}
          <Column label={t("followUs")}>
            <div className="flex items-center gap-3">
              {SOCIALS.map(({ label, href, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex size-10 items-center justify-center border border-cream/20 text-cream transition-colors duration-300 hover:border-cream hover:bg-cream hover:text-sage"
                >
                  <Icon />
                </a>
              ))}
            </div>
          </Column>

          {/* Newsletter */}
          <Column label={t("newsletter")}>
            <p className="text-sm font-light leading-relaxed text-cream/85">
              {tn("blurb")}
            </p>
            <NewsletterSignup />
          </Column>
        </motion.div>

        </div>

        <div className="h-px w-full bg-cream/25" aria-hidden />

        {/* Credentials */}
        <div className="flex flex-col items-center justify-between gap-4 py-6 text-center md:flex-row md:text-left">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs font-light text-cream/75">
            <Link href="/mentions-legales" className={link}>
              {t("legalNotice")}
            </Link>
            <Link href="/cgv" className={link}>
              {t("cgv")}
            </Link>
            <button
              type="button"
              onClick={() => CookieConsent.showPreferences()}
              className={cn(link, "cursor-pointer border-0 bg-transparent p-0")}
            >
              {t("manageCookies")}
            </button>
            <a
              href="https://pause-graphique.fr/"
              target="_blank"
              rel="noreferrer"
              className={link}
            >
              {t("design")}
            </a>
          </div>
          <p className="text-xs font-light text-cream/65">
            {t("credit")}{" "}
            <a
              href="https://sarahmoinard.com/"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-cream"
            >
              Sarah Moinard
            </a>
            ,{" "}
            <a
              href="https://github.com/maximebrmd/"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-cream"
            >
              Maxime Bourmaud
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
