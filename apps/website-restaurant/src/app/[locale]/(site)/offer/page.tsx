import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { CoffretCard, type CoffretItem } from "@/components/CoffretCard";
import { ContactBanner } from "@/components/ContactBanner";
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
// (the descriptive content lives in messages/<locale>/offer.json). They render
// as a 2×2 grid of image-top cards; the bespoke box carries a blurb instead of
// a "what's inside" list.
// The source photos are portrait, so each carries an object-position that keeps
// the plate centered in the card's 4:3 crop (the plates sit low in frame).
const COFFRETS = [
  { key: "saintThomas", value: "62RYDU9TLSXHJ", img: "/photos/offer/coffret-1.jpg", pos: "50% 80%" },
  { key: "maraichin", value: "HMVMTBH6SXNY2", img: "/photos/offer/coffret-2.jpg", pos: "50% 62%" },
  { key: "decouverte", value: "76693HM3279P8", img: "/photos/offer/coffret-3.jpg", pos: "50% 80%" },
  { key: "surMesure", value: "Z2LFBGE6LR7XL", img: "/photos/offer/coffret-4.jpg", pos: "50% 85%" },
] as const;

export default async function OfferPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("offer");
  const tc = await getTranslations("common");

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

      {/* The four gift boxes — image-top cards in a two-per-row grid */}
      <Section>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {COFFRETS.map((c, i) => {
            const isSurMesure = c.key === "surMesure";
            return (
              <CoffretCard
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
                imagePosition={c.pos}
                index={i}
              />
            );
          })}
        </div>
      </Section>

      <ContactBanner
        image="/photos/offer/footer.jpg"
        alt={t("contact.alt")}
        cta={{
          label: tc("contactUs"),
          href: "mailto:contact@lepetitsaintthomas.com",
        }}
      />
    </>
  );
}
