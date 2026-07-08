"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@lpst/shared-ui/utils";

/**
 * Language picker — renders "FR / EN" and swaps the locale in place, preserving
 * the current pathname (mirrors the Clos sister-site switcher).
 */
export function LocaleSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {routing.locales.map((loc, i) => (
        <span key={loc} className="flex items-center gap-1.5">
          {i > 0 ? (
            <span aria-hidden className="opacity-40">
              /
            </span>
          ) : null}
          <button
            type="button"
            aria-label={loc === "fr" ? "Français" : "English"}
            aria-current={loc === locale ? "true" : undefined}
            onClick={() => router.replace(pathname, { locale: loc })}
            className={cn(
              "cursor-pointer font-barlow text-[12px] font-semibold uppercase tracking-[0.1em] transition-opacity",
              loc === locale ? "opacity-100" : "opacity-50 hover:opacity-100",
            )}
          >
            {loc}
          </button>
        </span>
      ))}
    </div>
  );
}
