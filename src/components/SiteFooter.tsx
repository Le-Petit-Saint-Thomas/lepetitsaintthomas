"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import * as CookieConsent from "vanilla-cookieconsent";
import { FacebookIcon, InstagramIcon, TripadvisorIcon } from "@/components/icons";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { cn } from "@/lib/utils";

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

// Slide-underline link (editorial hover), terracotta on hover.
const link =
  "relative inline-block w-fit transition-colors duration-300 hover:text-primary after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100";

function ColumnLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-barlow text-[11px] font-semibold uppercase tracking-[0.22em] text-cream/45">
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
  return (
    <footer className="bg-ink font-barlow text-cream">
      <div className="mx-auto w-full max-w-screen-2xl px-5 md:px-10">
        {/* Wordmark */}
        <div className="flex justify-center pb-12 pt-16 md:pb-14 md:pt-20">
          <Image
            src="/logos/logo-large-white.svg"
            alt="Le Petit Saint Thomas"
            width={320}
            height={110}
            className="w-[min(260px,68vw)]"
          />
        </div>

        <div className="h-px w-full bg-cream/12" aria-hidden />

        {/* Columns */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={container}
          className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12"
        >
          {/* Contact */}
          <Column label="Nous trouver">
            <address className="text-sm font-light not-italic leading-relaxed text-cream/80">
              25 rue de Lattre de Tassigny
              <br />
              85710 La Garnache
            </address>
            <div className="flex flex-col gap-2 text-sm font-light text-cream/80">
              <a href="tel:+330251490599" className={link}>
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
          <Column label="Horaires">
            <div className="text-sm font-light leading-relaxed text-cream/80">
              <p className="font-medium text-cream">Ouvert</p>
              <p>
                du <span className="font-medium text-cream">mercredi au samedi</span>
                <br />
                12h15 – 13h45 et 19h30 – 21h00
              </p>
              <p className="mt-3">
                <span className="font-medium text-cream">Dimanche</span>
                <br />
                12h15 – 13h45
              </p>
            </div>
          </Column>

          {/* Social */}
          <Column label="Suivez-nous">
            <div className="flex items-center gap-3">
              {SOCIALS.map(({ label, href, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex size-10 items-center justify-center border border-cream/20 text-cream transition-colors duration-300 hover:border-primary hover:bg-primary hover:text-white"
                >
                  <Icon />
                </a>
              ))}
            </div>
            <p className="text-sm font-light leading-relaxed text-cream/70">
              Restaurant gastronomique BIB Michelin &amp; Maître Restaurateur, en
              Vendée.
            </p>
          </Column>

          {/* Newsletter */}
          <Column label="Newsletter">
            <p className="text-sm font-light leading-relaxed text-cream/70">
              Inscrivez-vous pour ne rien rater de nos actualités.
            </p>
            <NewsletterSignup />
          </Column>
        </motion.div>

        <div className="h-px w-full bg-cream/12" aria-hidden />

        {/* Credentials */}
        <div className="flex flex-col items-center justify-between gap-4 py-6 text-center md:flex-row md:text-left">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs font-light text-cream/60">
            <Link href="/mentions-legales" className={link}>
              Mentions légales
            </Link>
            <Link href="/cgv" className={link}>
              CGV
            </Link>
            <button
              type="button"
              onClick={() => CookieConsent.showPreferences()}
              className={cn(link, "cursor-pointer border-0 bg-transparent p-0")}
            >
              Gérer les cookies
            </button>
            <Link href="/photos" className={link}>
              © Photos
            </Link>
            <a
              href="https://pause-graphique.fr/"
              target="_blank"
              rel="noreferrer"
              className={link}
            >
              Graphisme
            </a>
          </div>
          <p className="text-xs font-light text-cream/45">
            © Création :{" "}
            <a
              href="https://sarahmoinard.com/"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-primary"
            >
              Sarah Moinard
            </a>
            ,{" "}
            <a
              href="https://github.com/maximebrmd/"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-primary"
            >
              Maxime Bourmaud
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
