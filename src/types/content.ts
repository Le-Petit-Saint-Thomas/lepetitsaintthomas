export type Housing = {
  slug: string;
  name: string;
  /** Optional shorter label used in compact contexts like the footer. Falls back to `name`. */
  footerName?: string;
  description: string;
  href: string;
  thumbImage: string;
  mainImage: string;
};

export type Service = {
  number: string;
  title: string;
  description: string;
  image: string;
};

export type Activity = {
  slug: string;
  title: string;
  image: string;
};

export type GalleryImage = {
  src: string;
  alt: string;
  /** Natural width/height of the photo. When set, the gallery renders the cell at the
   *  photo's real aspect ratio so nothing is cropped (object-cover with a matching
   *  ratio = no zoom). Omit to fall back to the layout's designed aspect. */
  aspect?: number;
};

export type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};
