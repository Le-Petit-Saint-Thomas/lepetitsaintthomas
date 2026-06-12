import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { InnerPageHero } from "@/components/InnerPageHero";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { Carousel } from "@/components/SlideCarousel";
import { Reviews, type Review } from "@/components/Reviews";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "restaurant" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: buildAlternates(locale, "/restaurant"),
  };
}

const primaryBtn =
  "inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary";

export default async function RestaurantPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("restaurant");
  const tc = await getTranslations("common");

  const rooms = [
    { src: "/photos/restaurant/carousel-room.jpg", title: t("rooms.room") },
    { src: "/photos/restaurant/carousel-veranda.jpg", title: t("rooms.veranda") },
    { src: "/photos/restaurant/carousel-terrace.jpg", title: t("rooms.terrace") },
  ];

  const galleryImages = [
    { src: "/photos/restaurant/gallery-1.jpg", alt: t("gallery.room") },
    { src: "/photos/restaurant/gallery-2.jpg", alt: t("gallery.dessert") },
    { src: "/photos/restaurant/gallery-3.jpg", alt: t("gallery.secondRoom") },
    { src: "/photos/restaurant/gallery-4.jpg", alt: t("gallery.dish") },
    { src: "/photos/restaurant/gallery-5.jpg", alt: t("gallery.michelin") },
    { src: "/photos/restaurant/gallery-6.jpg", alt: t("gallery.exterior") },
  ];

  const reviews: Review[] = [
    { content: t("reviews.review1"), user: "S. Guenot" },
    { content: t("reviews.review2"), user: "A. Hivert" },
    { content: t("reviews.review3"), user: "C. Gibier" },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("meta.title"), path: "/restaurant" }]}
      />
      <InnerPageHero
        eyebrow={t("hero.eyebrow")}
        title={t("hero.title")}
        image="/photos/restaurant/banner.jpg"
        alt={t("hero.alt")}
      />

      {/* Carousel + privatiser */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="w-full">
            <Carousel items={rooms} aspect="aspect-[3/2]" />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">{t("privatise.title")}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {t("privatise.paragraph")}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="flex flex-wrap gap-3">
              <Link href="/booking?type=restaurant" className={primaryBtn}>
                {t("privatise.book")}
              </Link>
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className={primaryBtn}
              >
                {t("privatise.request")}
              </a>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Notre carte */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
            <ParallaxImage
              src="/photos/restaurant/menu.png"
              alt={t("gallery.dish")}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">{t("menu.title")}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {t("menu.paragraph")}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="flex flex-wrap gap-3">
              <Link href="/menu" className={primaryBtn}>
                {tc("viewMenu")}
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Bons cadeaux + à emporter */}
      <Section>
        <div className="grid gap-12 md:grid-cols-2">
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <h2 className="font-serif text-3xl italic md:text-4xl">
              {t("gift.title")}
            </h2>
            <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              {t("gift.paragraph")}
            </p>
            <Link href="/offer" className={primaryBtn}>
              {tc("offerExperience")}
            </Link>
          </AnimatedFadeUp>
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <h2 className="font-serif text-3xl italic md:text-4xl">
              {t("takeaway.title")}
            </h2>
            <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              {t("takeaway.paragraph")}
            </p>
            <Link href="/takeaway" className={primaryBtn}>
              {t("takeaway.cta")}
            </Link>
          </AnimatedFadeUp>
        </div>
      </Section>

      <Reviews reviews={reviews} />
      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/restaurant/footer.jpg"
        alt={t("contact.alt")}
        cta={{ label: t("contact.cta"), href: "/booking?type=restaurant" }}
      />
    </>
  );
}
