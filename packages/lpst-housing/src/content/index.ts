import { en } from './en';
import { fr } from './fr';
import type { SiteContent } from './types';

/** Returns the structured site content for a locale (falls back to French). */
export const getContent = (locale: string): SiteContent =>
  locale === 'en' ? en : fr;

export type { SiteContent, HousingDetail, ActivityDetail } from './types';
