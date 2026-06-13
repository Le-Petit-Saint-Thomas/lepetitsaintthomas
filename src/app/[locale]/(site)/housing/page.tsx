import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Star, Coffee, Wine, Leaf, Sparkles, Truck } from "lucide-react";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { KenBurnsImage } from "@/components/motion/KenBurnsImage";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "housing" });
  // Accommodation is owned by the external leclosdupetitsaintthomas.com site
  // (the nav + home CTA link there). This internal page is kept for direct
  // visits but noindex'd so it doesn't compete — hence no hreflang alternates
  // and no sitemap entry either (see src/app/sitemap.ts).
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    robots: { index: false, follow: true },
  };
}

const villaImages = [
  "/photos/housing/arty.jpg",
  "/photos/housing/artistes.jpg",
  "/photos/housing/patio.jpg",
];

const serviceIcons = [Star, Coffee, Wine, Leaf, Sparkles, Truck];

export default async function HousingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("housing");

  const villas = (
    t.raw("villas") as { title: string; specs: string[] }[]
  ).map((villa, i) => ({ ...villa, src: villaImages[i] }));

  const services = (t.raw("services.items") as string[]).map((text, i) => ({
    Icon: serviceIcons[i],
    text,
  }));

  const galleryImages = [
    { src: "/photos/housing/gallery-1.jpg", alt: t("gallery.salon") },
    { src: "/photos/housing/gallery-2.jpg", alt: t("gallery.wallpaper") },
    { src: "/photos/housing/gallery-3.jpg", alt: t("gallery.bedroomBath") },
    { src: "/photos/housing/gallery-4.jpg", alt: t("gallery.fireplace") },
    { src: "/photos/housing/gallery-5.jpg", alt: t("gallery.kitchen") },
    { src: "/photos/housing/gallery-6.jpg", alt: t("gallery.bedroomDouble") },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("meta.title"), path: "/housing" }]}
      />
      {/* Hero — Clos wordmark over the banner */}
      <section className="relative flex min-h-svh min-h-dvh w-full items-center justify-center overflow-hidden">
        <KenBurnsImage
          src="/photos/housing/banner.jpg"
          alt={t("hero.alt")}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/40" />
        <AnimatedFadeUp className="relative z-10 px-6">
          {/* The hero is a visual wordmark; this is the page's only <h1>. Kept
              sr-only so the design is unchanged, and the logo is marked
              decorative (alt="") so the name isn't announced twice. */}
          <h1 className="sr-only">{t("hero.alt")}</h1>
          <Image
            src="/logos/logo-white-clos.svg"
            alt=""
            width={420}
            height={150}
            priority
            className="w-[min(360px,80vw)]"
          />
        </AnimatedFadeUp>
      </section>

      {/* Intro */}
      <Section>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
          <MotionH2>{t("intro.heading")}</MotionH2>
          <AnimatedFadeUp
            as="p"
            className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
          >
            {t("intro.p1")}
            <br />
            <br />
            {t("intro.p2")}
          </AnimatedFadeUp>
        </div>
      </Section>

      {/* Villas */}
      <section className="bg-[#d1c6b9]">
        <div className="mx-auto w-full max-w-screen-2xl px-5 py-16 md:px-10 md:py-24">
          <AnimatedFadeUp className="mb-12 flex justify-center">
            <Image
              src="/logos/logo-white-clos.svg"
              alt="Le Clos du Petit Saint Thomas"
              width={300}
              height={108}
              className="w-[min(240px,70vw)]"
            />
          </AnimatedFadeUp>
          <div className="grid gap-6 md:grid-cols-3">
            {villas.map((villa, i) => (
              <AnimatedFadeUp
                key={villa.title}
                delay={i * 0.1}
                className="flex flex-col bg-white"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <ParallaxImage
                    src={villa.src}
                    alt={villa.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-col items-center gap-3 px-6 py-7 text-center">
                  <h3 className="font-serif text-2xl italic">{villa.title}</h3>
                  <p className="font-barlow text-sm font-light leading-relaxed text-foreground/80">
                    {villa.specs.map((s, j) => (
                      <span key={s}>
                        {s}
                        {j < villa.specs.length - 1 && <br />}
                      </span>
                    ))}
                  </p>
                </div>
              </AnimatedFadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <Section>
        <div className="flex flex-col items-center gap-12">
          <div className="flex max-w-3xl flex-col items-center gap-6 text-center">
            <MotionH2>{t("services.heading")}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {t("services.p1")}
              <br />
              {t("services.p2")}
            </AnimatedFadeUp>
          </div>
          <div className="grid w-full gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {services.map(({ Icon, text }, i) => (
              <AnimatedFadeUp
                key={text}
                delay={(i % 3) * 0.08}
                className="flex flex-col items-center gap-4 text-center"
              >
                <Icon className="size-9 text-primary" strokeWidth={1.25} />
                <p className="font-barlow text-sm font-light leading-relaxed text-foreground/80">
                  {text}
                </p>
              </AnimatedFadeUp>
            ))}
          </div>
        </div>
      </Section>

      {/* Privatisation */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <ParallaxImage
              src="/photos/housing/champagne.jpg"
              alt={t("contactBanner.alt")}
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">{t("privatisation.heading")}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {t("privatisation.p1")}
              <br />
              {t("privatisation.p2")}
            </AnimatedFadeUp>
            <AnimatedFadeUp className="font-barlow text-sm font-light leading-relaxed text-foreground/80">
              <span className="font-semibold text-primary">
                {t("privatisation.onReservation")}
              </span>
              <br />
              {t("privatisation.phoneIntro")}{" "}
              <a
                href="tel:+330251490599"
                className="font-semibold text-foreground hover:text-primary"
              >
                02 51 49 05 99
              </a>{" "}
              {t("privatisation.emailIntro")}{" "}
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className="font-semibold text-foreground hover:text-primary"
              >
                reservationssaintthomas@gmail.com
              </a>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/housing/footer.png"
        alt={t("contactBanner.alt")}
        cta={{
          label: t("contactBanner.cta"),
          href: "mailto:contact@lepetitsaintthomas.com",
        }}
      />
    </>
  );
}
