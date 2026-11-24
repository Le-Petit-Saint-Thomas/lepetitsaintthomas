import { createNavigation } from 'next-intl/navigation';

import { routing } from './routing';

// Locale-aware drop-in replacements for next/link + next/navigation. Always
// import Link / useRouter / usePathname from here (not next/*) so the active
// locale is preserved across navigations.
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
