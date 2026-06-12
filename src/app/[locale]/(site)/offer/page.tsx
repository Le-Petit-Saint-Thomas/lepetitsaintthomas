import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { CoffretRow, type CoffretItem } from "@/components/CoffretRow";
import { PhotoGallery } from "@/components/PhotoGallery";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "offer" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: buildAlternates(locale, "/offer"),
  };
}

// The four gift boxes — PayPal "ncp" product ids + the photo paired with each
// (the descriptive content lives in messages/<locale>/offer.json).
const COFFRETS = [
  { key: "saintThomas", value: "62RYDU9TLSXHJ", img: "/photos/about/gallery-2.jpg" },
  { key: "maraichin", value: "HMVMTBH6SXNY2", img: "/photos/catering/dish.jpg" },
  { key: "decouverte", value: "76693HM3279P8", img: "/photos/about/gallery-6.jpg" },
  { key: "surMesure", value: "Z2LFBGE6LR7XL", img: "/photos/restaurant/menu.png" },
] as const;

export default async function OfferPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("offer");

  const galleryImages = [
    { src: "/photos/restaurant/gallery-1.jpg", alt: t("gallery.room") },
    { src: "/photos/restaurant/gallery-2.jpg", alt: t("gallery.dessert") },
    { src: "/photos/restaurant/gallery-3.jpg", alt: t("gallery.secondRoom") },
    { src: "/photos/restaurant/gallery-4.jpg", alt: t("gallery.dish") },
    { src: "/photos/restaurant/gallery-5.jpg", alt: t("gallery.michelin") },
    { src: "/photos/restaurant/gallery-6.jpg", alt: t("gallery.exterior") },
  ];

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("meta.title"), path: "/offer" }]}
      />
      <PageHeader title={t("header.title")}>
        <p>{t("header.p1")}</p>
      </PageHeader>

      {/* Lead — the physical gift card + how it works */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden lg:order-2">
            <ParallaxImage
              src="/photos/offer/offer-6.jpg"
              alt={t("escapade.alt")}
              fill
              sizes="(max-width: 1024px) 80vw, 40vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">{t("escapade.title")}</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              {t("escapade.intro")}
            </AnimatedFadeUp>
            <ol className="flex flex-col gap-5">
              {[1, 2, 3].map((n) => (
                <AnimatedFadeUp
                  key={n}
                  as="li"
                  delay={0.05 * n}
                  className="flex items-start gap-4"
                >
                  <span className="font-serif text-3xl italic leading-none text-primary">
                    {n}
                  </span>
                  <span className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
                    {t(`escapade.step${n}`)}
                  </span>
                </AnimatedFadeUp>
              ))}
            </ol>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-[13px] font-medium italic text-primary"
            >
              {t("escapade.note")}
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* The four gift boxes — alternating editorial rows */}
      {COFFRETS.map((c, i) => {
        const isSurMesure = c.key === "surMesure";
        return (
          <CoffretRow
            key={c.key}
            name={t(`coffrets.${c.key}.name`)}
            price={t(`coffrets.${c.key}.price`)}
            items={
              isSurMesure
                ? undefined
                : (t.raw(`coffrets.${c.key}.items`) as CoffretItem[])
            }
            description={
              isSurMesure ? t("coffrets.surMesure.description") : undefined
            }
            buttonLabel={t("paypal.button")}
            paypalValue={c.value}
            image={{ src: c.img, alt: t(`coffrets.${c.key}.alt`) }}
            reverse={i % 2 === 1}
            tinted={i % 2 === 0}
          />
        );
      })}

      <PhotoGallery images={galleryImages} />
    </>
  );
}
