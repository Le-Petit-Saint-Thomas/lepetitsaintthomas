'use client';

import { useLocale } from 'next-intl';

import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

export const LocaleSwitcher = ({ className = '' }: { className?: string }) => {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className={`flex items-center gap-[6px] ${className}`}>
      {routing.locales.map((loc, i) => (
        <span key={loc} className="flex items-center gap-[6px]">
          {i > 0 ? (
            <span aria-hidden className="opacity-40">
              /
            </span>
          ) : null}
          <button
            type="button"
            aria-label={loc === 'fr' ? 'Français' : 'English'}
            aria-current={loc === locale ? 'true' : undefined}
            onClick={() => router.replace(pathname, { locale: loc })}
            className={`cursor-pointer font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase transition-opacity lg:text-[14px] ${
              loc === locale ? 'opacity-100' : 'opacity-50 hover:opacity-100'
            }`}
          >
            {loc}
          </button>
        </span>
      ))}
    </div>
  );
};
