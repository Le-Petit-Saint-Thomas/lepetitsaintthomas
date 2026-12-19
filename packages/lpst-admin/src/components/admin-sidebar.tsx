'use client';

import { useAuth } from 'lpst-api-hooks/auth';
import {
  FileText,
  Megaphone,
  ClipboardList,
  CalendarOff,
  Gift,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { usePropertyContext } from './property-provider';
import { PropertySwitcher } from './property-switcher';

interface NavEntry {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV: NavEntry[] = [
  { href: '/menus', icon: FileText, label: 'Menus' },
  { href: '/announcement', icon: Megaphone, label: 'Popup' },
  { href: '/bookings', icon: ClipboardList, label: 'Réservations' },
  { href: '/availability', icon: CalendarOff, label: 'Disponibilités' },
  { href: '/gift-cards', icon: Gift, label: 'Bons cadeaux' },
];

const NavItem = ({
  entry,
  active,
  disabled,
  onNavigate,
}: {
  entry: NavEntry;
  active: boolean;
  disabled: boolean;
  onNavigate?: () => void;
}) => {
  const Icon = entry.icon;

  const base =
    'flex items-center gap-3 border-l-2 px-4 py-2.5 font-barlow text-sm transition-colors';

  if (disabled) {
    return (
      <span
        aria-disabled="true"
        className={`${base} text-foreground/30 cursor-not-allowed border-transparent`}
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
      aria-current={active ? 'page' : undefined}
      className={`${base} ${
        active
          ? 'border-primary text-primary bg-white font-medium'
          : 'text-foreground/70 hover:text-foreground border-transparent hover:bg-white/60'
      }`}
    >
      <Icon className="size-4" />
      {entry.label}
    </Link>
  );
};

/**
 * Persistent backoffice navigation: property switcher, section nav (active via
 * pathname), and a user footer. Rendered fixed on desktop and inside the mobile
 * drawer. `onNavigate` lets the drawer close itself when a link is followed.
 */
export const AdminSidebar = ({ onNavigate }: { onNavigate?: () => void }) => {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { property } = usePropertyContext();
  const navDisabled = property.status !== 'live';

  return (
    <div className="bg-cream flex h-full flex-col">
      <div className="border-border border-b px-5 py-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center justify-center"
        >
          <Image
            src="/logos/logo-orange.svg"
            alt="Le Petit Saint Thomas"
            width={160}
            height={40}
            priority
            className="h-6 w-auto"
          />
        </Link>
      </div>

      <div className="border-border border-b px-3 py-3">
        <PropertySwitcher />
        {property.siteUrl && (
          <a
            href={property.siteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-barlow text-primary mt-2 flex items-center gap-2 px-1 py-1.5 text-xs font-semibold tracking-[0.14em] uppercase transition-opacity hover:opacity-70"
          >
            <ExternalLink className="size-3.5" />
            Voir le site
          </a>
        )}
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

      <div className="border-border mt-auto border-t px-4 py-4">
        <div className="mb-3 flex items-center gap-3">
          {user?.picture ? (
            // Google avatar (lh3.googleusercontent.com): load it directly in
            // the browser with no Referer — Google's hotlink protection 403s
            // referred/optimizer-proxied requests for per-user avatars.
            <Image
              src={user.picture}
              alt=""
              width={36}
              height={36}
              unoptimized
              referrerPolicy="no-referrer"
              className="size-9 rounded-full object-cover"
            />
          ) : (
            <div className="bg-cream-2 size-9 rounded-full" />
          )}
          <div className="min-w-0">
            <p className="font-barlow text-foreground truncate text-sm font-medium">
              {user?.displayName ?? '—'}
            </p>
            <p className="font-barlow text-foreground/50 truncate text-xs">
              {user?.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="border-border font-barlow text-foreground/70 hover:border-primary hover:text-primary flex w-full items-center gap-2 border px-3 py-2 text-xs font-semibold tracking-[0.14em] uppercase transition-colors"
        >
          <LogOut className="size-4" />
          Déconnexion
        </button>
      </div>
    </div>
  );
};
