import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { InnerPageHero } from "@/components/InnerPageHero";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { FeatureRow } from "@/components/home/FeatureRow";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { Reviews, type Review } from "@/components/Reviews";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "catering" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: buildAlternates(locale, "/catering"),
  };
}

const primaryBtn =
  "inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary";

export default async function CateringPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("catering");
  const tc = await getTranslations("common");

  const galleryImages = [
    { src: "/photos/catering/gallery-1.jpg", alt: t("gallery.alt1") },
    { src: "/photos/catering/gallery-2.jpg", alt: t("gallery.alt2") },
    { src: "/photos/catering/gallery-3.jpg", alt: t("gallery.alt3") },
    { src: "/photos/catering/gallery-4.jpg", alt: t("gallery.alt4") },
    { src: "/photos/catering/gallery-5.jpg", alt: t("gallery.alt5") },
    { src: "/photos/catering/gallery-6.jpg", alt: t("gallery.alt6") },
  ];

  const reviews: Review[] = [
    { content: t("reviews.r1"), user: "Clothilde & Denis" },
    {
      content: t("reviews.r2"),
      user: "Gwendoline Rondeau, wedding planneur agence So’Happy Events",
    },
    { content: t("reviews.r3"), user: "Aurore & Yohann" },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("meta.title"), path: "/catering" }]}
      />
      <InnerPageHero
        eyebrow={t("hero.eyebrow")}
        title={t("hero.title")}
        image="/photos/catering/mariage-bougeard-471.jpg"
        alt={t("hero.alt")}
      />

      <FeatureRow
        tinted
        title={t("wedding.title")}
        image={{
          src: "/photos/catering/champagne.jpg",
          alt: t("wedding.alt"),
          width: 491,
          height: 466,
        }}
        paragraphs={[t("wedding.p1")]}
        ctas={[
          {
            label: t("wedding.cta"),
            href: "/booking?type=catering",
            primary: true,
          },
        ]}
      />

      <FeatureRow
        reverse
        title={t("private.title")}
        image={{
          src: "/photos/catering/wedding-table.jpg",
          alt: t("private.alt"),
          width: 491,
          height: 466,
        }}
        paragraphs={[t("private.p1")]}
        ctas={[
          {
            label: t("private.cta"),
            href: "/booking?type=catering",
            primary: true,
          },
        ]}
      />

      <FeatureRow
        tinted
        title={t("business.title")}
        image={{
          src: "/photos/catering/appetizer.png",
          alt: t("business.alt"),
          width: 491,
          height: 466,
        }}
        paragraphs={[t("business.p1")]}
        ctas={[
          {
            label: t("business.cta"),
            href: "/booking?type=catering",
            primary: true,
          },
        ]}
      />

      {/* À emporter — bespoke (phone/mail inline) */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <ParallaxImage
              src="/photos/catering/dish.jpg"
              alt={t("takeaway.alt")}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover object-[43%_center]"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">{t("takeaway.title")}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {t("takeaway.p1")}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              <span className="font-medium text-primary">
                {t("takeaway.onlyBooking")}
              </span>
              <br />
              {t("takeaway.byPhone")}{" "}
              <a
                href="tel:+330251490599"
                className="font-medium text-foreground hover:text-primary"
              >
                02 51 49 05 99
              </a>{" "}
              {t("takeaway.byMail")}{" "}
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className="font-medium text-foreground hover:text-primary"
              >
                reservationssaintthomas@gmail.com
              </a>
            </AnimatedFadeUp>
            <AnimatedFadeUp>
              <Link href="/takeaway" className={primaryBtn}>
                {t("takeaway.cta")}
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      <Reviews reviews={reviews} />
      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/catering/footer.jpg"
        alt={t("contact.alt")}
        cta={{
          label: tc("contactUs"),
          href: "mailto:contact@lepetitsaintthomas.com",
        }}
      />
    </>
  );
}
