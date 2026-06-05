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
};

export type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};
