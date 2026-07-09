"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  FileText,
  Megaphone,
  ClipboardList,
  CalendarOff,
  LogOut,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@lpst/api-hooks/auth";
import { usePropertyContext } from "./PropertyProvider";

interface NavEntry {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV: NavEntry[] = [
  { href: "/menus", label: "Menus", icon: FileText },
  { href: "/announcement", label: "Popup", icon: Megaphone },
  { href: "/bookings", label: "Réservations", icon: ClipboardList },
  { href: "/availability", label: "Disponibilités", icon: CalendarOff },
];

function NavItem({
  entry,
  active,
  disabled,
  onNavigate,
}: {
  entry: NavEntry;
  active: boolean;
  disabled: boolean;
  onNavigate?: () => void;
}) {
  const Icon = entry.icon;
  const base =
    "flex items-center gap-3 border-l-2 px-4 py-2.5 font-barlow text-sm transition-colors";

  if (disabled) {
    return (
      <span
        aria-disabled="true"
        className={`${base} cursor-not-allowed border-transparent text-foreground/30`}
      >
        <Icon className="size-4" />
        {entry.label}
      </span>
    );
  }

  return (
    <Link
      href={entry.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`${base} ${
        active
          ? "border-primary bg-white font-medium text-primary"
          : "border-transparent text-foreground/70 hover:bg-white/60 hover:text-foreground"
      }`}
    >
      <Icon className="size-4" />
      {entry.label}
    </Link>
  );
}

/**
 * Persistent backoffice navigation: property switcher, section nav (active via
 * pathname), and a user footer. Rendered fixed on desktop and inside the mobile
 * drawer. `onNavigate` lets the drawer close itself when a link is followed.
 */
export function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { property } = usePropertyContext();
  const navDisabled = property.status !== "live";

  return (
    <div className="flex h-full flex-col bg-cream">
      <div className="border-b border-border px-5 py-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5"
        >
          <Image
            src="/logos/logo-orange.svg"
            alt="Le Petit Saint Thomas"
            width={160}
            height={40}
            priority
            className="h-6 w-auto"
          />
          <span className="font-barlow text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/45">
            Admin
          </span>
        </Link>
      </div>

      <div className="border-b border-border px-3 py-3">
        <div className="border border-border bg-white px-3 py-2">
          <p className="font-barlow text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground/40">
            Propriété
          </p>
          <p className="mt-0.5 font-serif text-base italic leading-tight text-foreground">
            {property.shortName}
          </p>
        </div>
      </div>

      <nav className="flex flex-col py-3">
        {NAV.map((entry) => (
          <NavItem
            key={entry.href}
            entry={entry}
            active={pathname === entry.href}
            disabled={navDisabled}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="mt-auto border-t border-border px-4 py-4">
        <div className="mb-3 flex items-center gap-3">
          {user?.picture ? (
            <Image
              src={user.picture}
              alt=""
              width={36}
              height={36}
              className="size-9 rounded-full object-cover"
            />
          ) : (
            <div className="size-9 rounded-full bg-cream-2" />
          )}
          <div className="min-w-0">
            <p className="truncate font-barlow text-sm font-medium text-foreground">
              {user?.displayName ?? "—"}
            </p>
            <p className="truncate font-barlow text-xs text-foreground/50">
              {user?.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="mb-2 flex w-full items-center gap-2 border border-border px-3 py-2 font-barlow text-xs font-semibold uppercase tracking-[0.14em] text-foreground/70 transition-colors hover:border-primary hover:text-primary"
        >
          <LogOut className="size-4" />
          Déconnexion
        </button>
        <a
          href="https://lepetitsaintthomas.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3 py-1.5 font-barlow text-xs font-semibold uppercase tracking-[0.14em] text-primary transition-opacity hover:opacity-70"
        >
          <ExternalLink className="size-3.5" />
          Voir le site
        </a>
      </div>
    </div>
  );
}
