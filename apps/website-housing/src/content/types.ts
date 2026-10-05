import type {
  Activity,
  FooterLink,
  GalleryImage,
  Housing,
  Service,
} from '@/types/content';

export type HousingDetail = Housing & {
  /** Optional hero overrides (e.g. "Bienvenue au" + "Clos du Petit Saint Thomas"). Fall back to the shared welcomeTo label + name. */
  heroWelcome?: string;
  heroName?: string;
  tagline: string;
  intro: string;
  storyHeading: string;
  storyBody: string;
  designToneSubtitle: string;
  rooms: { count: string; name: string; description: string }[];
  roomFeaturesTitle: string;
  roomFeatures: string[];
  amenitiesSubtitle: string;
  amenities: { title: string; description: string }[];
  locationHeading: string;
  locationBody: string;
  galleryHeading: string;
  galleryBlurb: string;
  galleryImages: GalleryImage[];
};

export type ActivityDetail = Activity & {
  tagline: string;
  description: string;
};

export interface GalleryGroup {
  slug: string;
  anchor: string;
  label: string;
  /** Main axis the room belongs to (groups the gallery + nav into the 3 housings). */
  axis: string;
  images: GalleryImage[];
}

export interface Contact {
  address: string;
  email: string;
  emailHref: string;
  phone: string;
  phoneHref: string;
}

/** Full set of locale-dependent structured content for the site. */
export interface SiteContent {
  housings: Housing[];
  housingDetails: Record<string, HousingDetail>;
  services: Service[];
  extraServices: Service[];
  allServices: Service[];
  activities: Activity[];
  activityDetails: ActivityDetail[];
  extraActivityDetails: ActivityDetail[];
  allActivityDetails: ActivityDetail[];
  galleryImages: GalleryImage[];
  fullGallery: GalleryImage[];
  galleryByHousing: GalleryGroup[];
  faqs: { q: string; a: string }[];
  contact: Contact;
  sitemapLinks: FooterLink[];
  socialLinks: FooterLink[];
}
