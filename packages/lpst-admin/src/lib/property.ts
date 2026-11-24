/**
 * Two-property model for the admin backoffice.
 *
 * This is the seam where per-property data scoping plugs in later: today every
 * api-hook is single-tenant (LPST). When Le Clos goes live, flip its `status`
 * to "live" and thread `property.id` into the api-hooks — nothing else in the
 * shell/sidebar/switcher needs to change.
 */
export type PropertyStatus = 'live' | 'coming_soon';

export interface Property {
  id: string;
  /** Full legal name — used in the coming-soon panel and switcher list. */
  name: string;
  /** Compact label for the sidebar switcher trigger. */
  shortName: string;
  status: PropertyStatus;
  /** Public marketing site for this property (omitted while none exists). */
  siteUrl?: string;
}

export const PROPERTIES: Property[] = [
  {
    id: 'lpst',
    name: 'Le Petit Saint Thomas',
    shortName: 'Le Petit Saint Thomas',
    siteUrl: 'https://lepetitsaintthomas.com',
    status: 'live',
  },
  {
    id: 'leclos',
    name: 'Le Clos du Petit Saint Thomas',
    shortName: 'Le Clos',
    siteUrl: 'https://leclosdupetitsaintthomas.com',
    status: 'coming_soon',
  },
];

export const DEFAULT_PROPERTY_ID = 'lpst';
