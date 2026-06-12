"use client";

import Image from "next/image";
import Link from "next/link";
import * as CookieConsent from "vanilla-cookieconsent";
import { FacebookIcon, InstagramIcon, TripadvisorIcon } from "@/components/icons";
import { NewsletterSignup } from "@/components/NewsletterSignup";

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

function ColumnHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="inline-block border-b-2 border-primary pb-1 font-barlow text-sm font-semibold uppercase tracking-[0.12em]">
      {children}
    </h3>
  );
}

export function SiteFooter() {
  return (
    <footer className="font-barlow">
      {/* Logo band */}
      <div className="flex items-center justify-center bg-[#404040] py-10">
        <Image
          src="/logos/logo-large-white.svg"
          alt="Le Petit Saint Thomas"
          width={320}
          height={110}
          className="w-[min(280px,70vw)]"
        />
      </div>

      {/* Three columns */}
      <div className="grid gap-10 bg-[#404040] px-8 pb-12 text-sm font-light text-white md:px-12 lg:grid-cols-3 lg:gap-0 lg:px-16">
        {/* Contact + social */}
        <div className="flex flex-col gap-5 lg:pr-10">
          <div className="flex items-center gap-3">
            {SOCIALS.map(({ label, href, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white transition-opacity duration-300 hover:opacity-80"
              >
                <Icon />
              </a>
            ))}
          </div>
          <address className="not-italic leading-relaxed">
            <span className="font-semibold">Le Petit Saint Thomas</span>
            <br />
            25 rue de Lattre de Tassigny
            <br />
            85710 La Garnache
            <br />
            <a
              href="tel:+330251490599"
              className="text-white transition-colors hover:text-primary"
            >
              02 51 49 05 99
            </a>
          </address>
          <div className="flex flex-col gap-1">
            <a
              href="mailto:contact@lepetitsaintthomas.com"
              className="text-white transition-colors hover:text-primary"
            >
              contact@lepetitsaintthomas.com
            </a>
            <a
              href="mailto:reservationssaintthomas@gmail.com"
              className="text-white transition-colors hover:text-primary"
            >
              reservationssaintthomas@gmail.com
            </a>
          </div>
        </div>

        {/* Newsletter */}
        <div className="flex flex-col gap-3 lg:border-x lg:border-white/20 lg:px-10">
          <ColumnHeading>Newsletter</ColumnHeading>
          <p className="leading-relaxed">
            Inscrivez-vous à notre newsletter pour ne rien rater de nos
            actualités.
          </p>
          <NewsletterSignup />
        </div>

        {/* Hours */}
        <div className="flex flex-col gap-4 lg:pl-10">
          <ColumnHeading>Horaires</ColumnHeading>
          <p className="leading-relaxed">
            <span className="font-semibold">Ouvert</span>
            <br />
            du <span className="font-semibold">mercredi au samedi&nbsp;:</span>
            <br />
            12h15 - 13h45 et 19h30 - 21h00
            <br />
            <br />
            <span className="font-semibold">Dimanche</span>&nbsp;: 12h15 - 13h45
          </p>
        </div>
      </div>

      {/* Credentials */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 bg-black px-8 py-3 text-center text-xs font-light text-white">
        <Link href="/cgv" className="transition-colors hover:text-primary">
          Mentions légales et CGV
        </Link>
        <button
          type="button"
          onClick={() => CookieConsent.showPreferences()}
          className="cursor-pointer border-0 bg-transparent p-0 text-white transition-colors hover:text-primary"
        >
          Gérer les cookies
        </button>
        <Link href="/photos" className="transition-colors hover:text-primary">
          © Photos
        </Link>
        <a
          href="https://pause-graphique.fr/"
          target="_blank"
          rel="noreferrer"
          className="transition-colors hover:text-primary"
        >
          Graphisme
        </a>
        <span>
          © Création&nbsp;:{" "}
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
        </span>
      </div>
    </footer>
  );
}
