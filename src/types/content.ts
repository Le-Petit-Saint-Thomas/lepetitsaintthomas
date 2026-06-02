export type Housing = {
  slug: string;
  name: string;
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
