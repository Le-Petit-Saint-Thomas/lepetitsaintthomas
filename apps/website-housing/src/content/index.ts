import type { Locale } from "@/i18n/routing";
import type { SiteContent } from "./types";
import { fr } from "./fr";
import { en } from "./en";

const BY_LOCALE: Record<Locale, SiteContent> = { fr, en };

/** Returns the structured site content for a locale (falls back to French). */
export function getContent(locale: Locale): SiteContent {
  return BY_LOCALE[locale] ?? fr;
}

export type { SiteContent, HousingDetail, ActivityDetail } from "./types";
