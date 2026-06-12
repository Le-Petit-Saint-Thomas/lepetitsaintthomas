import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

// Per-page namespaces, each in messages/<locale>/<ns>.json, merged on top of the
// shared base catalog messages/<locale>.json (meta, nav, footer, common, form…).
const NAMESPACES = [
  "home",
  "about",
  "restaurant",
  "catering",
  "housing",
  "menu",
  "offer",
  "press",
  "video",
  "shop",
  "takeaway",
  "booking",
  "cgv",
  "legalNotice",
] as const;

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const base = (await import(`../../messages/${locale}.json`)).default;

  const nsEntries = await Promise.all(
    NAMESPACES.map(async (ns) => {
      try {
        return [
          ns,
          (await import(`../../messages/${locale}/${ns}.json`)).default,
        ] as const;
      } catch {
        return [ns, {}] as const;
      }
    }),
  );

  return {
    locale,
    messages: { ...base, ...Object.fromEntries(nsEntries) },
  };
});
