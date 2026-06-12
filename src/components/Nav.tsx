"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { cn } from "@/lib/utils";

const HAMBURGER_TRANSITION = { duration: 0.5, ease: [0.65, 0, 0.35, 1] as const };
const BAR_TRANSITION = { duration: 0.45, ease: [0.65, 0, 0.35, 1] as const };
const LOGO_TRANSITION = { duration: 0.9, ease: [0.16, 1, 0.3, 1] as const };

type NavLink = { label: string; href: string; external?: boolean };

const LINKS: NavLink[] = [
  { label: "À propos", href: "/about" },
  { label: "Restaurant", href: "/restaurant" },
  { label: "Traiteur", href: "/catering" },
  {
    label: "Hébergement",
    href: "https://www.leclosdupetitsaintthomas.com/",
    external: true,
  },
  { label: "Menu", href: "/menu" },
];

export function Nav() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 40);
    if (open) {
      setHidden(false);
      return;
    }
    const previous = scrollY.getPrevious() ?? 0;
    const delta = latest - previous;
    if (Math.abs(delta) < 6) return;
    if (delta > 0 && latest > 140) setHidden(true);
    else if (delta < 0) setHidden(false);
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  // Over the hero (top, menu closed): white text on a dark scrim. Once scrolled,
  // the bar gets a solid cream backing with ink text. The open mobile panel is
  // always cream, so the bar switches to ink while it's open.
  const onLight = scrolled || open;

  const linkBase =
    "relative font-barlow text-[13px] font-medium uppercase tracking-[0.16em] after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100";

  return (
    <>
      {/* Readability scrim behind the bar when it sits over the hero. */}
      <motion.div
        aria-hidden
        initial={false}
        animate={{ y: hidden ? "-100%" : "0%", opacity: onLight ? 0 : 1 }}
        transition={BAR_TRANSITION}
        className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[120px] bg-gradient-to-b from-black/45 to-transparent"
      />

      <motion.header
        initial={false}
        animate={{ y: hidden ? "-100%" : "0%" }}
        transition={BAR_TRANSITION}
        className={cn(
          // z-50 keeps the bar (and its close button) above the open menu panel
          // (z-40); otherwise the cream panel would cover the X.
          "fixed inset-x-0 top-0 z-50 transition-colors duration-500",
          open
            ? "bg-transparent text-foreground"
            : onLight
              ? "bg-background/95 text-foreground shadow-[0_1px_0_0_var(--color-border)] backdrop-blur"
              : "bg-transparent text-white"
        )}
      >
        <nav
          aria-label="Navigation principale"
          className="mx-auto flex h-[68px] max-w-screen-2xl items-center justify-between px-5 md:h-[88px] md:px-10"
        >
          {/* Bar logo — shown only when the menu is closed. Shares layoutId with
              the panel logo, so opening the menu animates the wordmark FROM here
              INTO the open panel (framer shared-layout transition). */}
          {!open && (
            <motion.div
              layoutId="brand-logo"
              transition={LOGO_TRANSITION}
            >
              <Link href="/" aria-label="Accueil">
                {/* Two logo variants cross-faded so the wordmark stays legible
                    on either background without a layout shift. */}
                <span className="relative block h-8 w-[150px] md:h-10 md:w-[190px]">
                  <Image
                    src="/logos/logo-blanc.svg"
                    alt="Le Petit Saint Thomas"
                    fill
                    priority
                    className={cn(
                      "object-contain object-left transition-opacity duration-500",
                      onLight ? "opacity-0" : "opacity-100"
                    )}
                  />
                  <Image
                    src="/logos/logo-orange.svg"
                    alt=""
                    fill
                    className={cn(
                      "object-contain object-left transition-opacity duration-500",
                      onLight ? "opacity-100" : "opacity-0"
                    )}
                  />
                </span>
              </Link>
            </motion.div>
          )}

          {/* Desktop links */}
          <div className="hidden items-center gap-7 lg:flex">
            {LINKS.map((l) =>
              l.external ? (
                <a
                  key={l.href}
                  href={l.href}
                  rel="noopener noreferrer"
                  className={linkBase}
                >
                  {l.label}
                </a>
              ) : (
                <Link key={l.href} href={l.href} className={linkBase}>
                  {l.label}
                </Link>
              )
            )}
            <Link
              href="/offer"
              className={cn(
                "border px-4 py-2 font-barlow text-[12px] font-semibold uppercase tracking-[0.16em] transition-colors duration-300",
                onLight
                  ? "border-primary text-primary hover:bg-primary hover:text-white"
                  : "border-white text-white hover:bg-white hover:text-foreground"
              )}
            >
              Offrir
            </Link>
            <Link
              href="/booking"
              className="border border-primary bg-primary px-4 py-2 font-barlow text-[12px] font-semibold uppercase tracking-[0.16em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
            >
              Réserver
            </Link>
          </div>

          {/* Mobile hamburger */}
          <button
            type="button"
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            aria-controls="primary-menu"
            onClick={() => setOpen((v) => !v)}
            className="relative ml-auto h-8 w-10 cursor-pointer lg:hidden"
          >
            <motion.span
              aria-hidden
              className="absolute left-2 block h-px w-6 origin-center bg-current"
              style={{ top: 15 }}
              initial={false}
              animate={{ y: open ? 0 : -4, rotate: open ? 45 : 0 }}
              transition={HAMBURGER_TRANSITION}
            />
            <motion.span
              aria-hidden
              className="absolute left-2 block h-px w-6 origin-center bg-current"
              style={{ top: 15 }}
              initial={false}
              animate={{ y: open ? 0 : 4, rotate: open ? -45 : 0 }}
              transition={HAMBURGER_TRANSITION}
            />
          </button>
        </nav>
      </motion.header>

      {/* Mobile overlay + panel */}
      <div
        aria-hidden={!open}
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-30 bg-black/30 transition-opacity duration-500 lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
      <motion.aside
        id="primary-menu"
        aria-label="Menu du site"
        aria-hidden={!open}
        initial={false}
        animate={{ x: open ? "0%" : "100%" }}
        transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }}
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[380px] flex-col bg-cream px-8 pb-12 pt-0 text-foreground lg:hidden"
      >
        {/* Logo row mirrors the bar height so the wordmark lands on the same
            line as the close button (logo left, X right), at the same size. */}
        {open && (
          <div className="flex h-[68px] items-center md:h-[88px]">
            <motion.div layoutId="brand-logo" transition={LOGO_TRANSITION}>
              <span className="relative block h-8 w-[150px] md:h-10 md:w-[190px]">
                <Image
                  src="/logos/logo-orange.svg"
                  alt="Le Petit Saint Thomas"
                  fill
                  className="object-contain object-left"
                />
              </span>
            </motion.div>
          </div>
        )}
        <ul className="mt-10 flex flex-col gap-6">
          {LINKS.map((l) => (
            <li key={l.href}>
              {l.external ? (
                <a
                  href={l.href}
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="font-serif text-3xl italic"
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="font-serif text-3xl italic"
                >
                  {l.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-col gap-3">
          <Link
            href="/booking"
            onClick={() => setOpen(false)}
            className="border border-primary bg-primary px-5 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white"
          >
            Réserver une table
          </Link>
          <Link
            href="/offer"
            onClick={() => setOpen(false)}
            className="border border-primary px-5 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary"
          >
            Offrir une expérience
          </Link>
        </div>
      </motion.aside>
    </>
  );
}
