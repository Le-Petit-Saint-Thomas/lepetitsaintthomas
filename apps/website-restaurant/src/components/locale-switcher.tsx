'use client';

import { cn } from '@lpst/shared-ui/utils';
import { useLocale } from 'next-intl';

import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

/**
 * Language picker — renders "FR / EN" and swaps the locale in place, preserving
 * the current pathname (mirrors the Clos sister-site switcher).
 */
export const LocaleSwitcher = ({ className }: { className?: string }) => {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      {routing.locales.map((loc, i) => (
        <span key={loc} className="flex items-center gap-1.5">
          {i > 0 ? (
            <span aria-hidden className="opacity-40">
              /
            </span>
          ) : null}
          <button
            type="button"
            aria-label={loc === 'fr' ? 'FR — Français' : 'EN — English'}
            aria-current={loc === locale ? 'true' : undefined}
            onClick={() => router.replace(pathname, { locale: loc })}
            className={cn(
              'font-barlow cursor-pointer text-[12px] font-semibold tracking-[0.1em] uppercase transition-opacity',
              loc === locale ? 'opacity-100' : 'opacity-50 hover:opacity-100'
            )}
          >
            {loc}
          </button>
        </span>
      ))}
    </div>
  );
};
