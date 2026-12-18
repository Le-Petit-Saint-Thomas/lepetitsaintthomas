export interface Housing {
  slug: string;
  name: string;
  /** Optional shorter label used in compact contexts like the footer. Falls back to `name`. */
  footerName?: string;
  description: string;
  href: string;
  thumbImage: string;
  mainImage: string;
}

export interface Service {
  number: string;
  title: string;
  description: string;
  image: string;
  /** CSS object-position for the cover crop; defaults to centered. */
  imagePosition?: string;
  /**
   * Optional full-detail menu pages (the printed "carte des services" flyer),
   * one or more localized images shown in a "Voir plus" popup. Locale is baked
   * in via the per-locale content file, so fr.ts points to the FR pages and
   * en.ts to the EN pages. Cards without this render no popup trigger.
   */
  detailImages?: string[];
}

export interface Activity {
  slug: string;
  title: string;
  image: string;
  /** CSS object-position for the cover crop; defaults to centered. */
  imagePosition?: string;
}

export interface GalleryImage {
  src: string;
  alt: string;
  /** Natural width/height of the photo. When set, the gallery renders the cell at the
   *  photo's real aspect ratio so nothing is cropped (object-cover with a matching
   *  ratio = no zoom). Omit to fall back to the layout's designed aspect. */
  aspect?: number;
}

export interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
}

export type LegalBlock =
  | { readonly kind: 'p'; readonly text: string }
  | { readonly kind: 'ul'; readonly items: readonly string[] }
  | {
      readonly kind: 'link';
      readonly href: string;
      readonly linkText: string;
      readonly text?: string;
    };

export interface LegalSection {
  readonly title: string;
  readonly blocks: readonly LegalBlock[];
}
