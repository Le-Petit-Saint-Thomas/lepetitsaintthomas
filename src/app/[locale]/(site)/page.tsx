import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { HomeHero } from "@/components/home/HomeHero";
import { FeatureCards } from "@/components/home/FeatureCards";
import { FeatureRow, type FeatureRowProps } from "@/components/home/FeatureRow";
import { ReservationFormSection } from "@/components/ReservationFormSection";
import { JsonLd } from "@/components/JsonLd";
import { restaurantSchema, websiteSchema } from "@/lib/structuredData";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: buildAlternates(locale, "/") };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tc = await getTranslations("common");

  const ROWS: FeatureRowProps[] = [
    {
      title: t("rows.restaurant.title"),
      image: {
        src: "/photos/home/david-magali.jpg",
        alt: t("rows.restaurant.alt"),
        width: 496,
        height: 467,
      },
      paragraphs: [t("rows.restaurant.p1"), t("rows.restaurant.p2")],
      ctas: [
        { label: tc("learnMore"), href: "/about" },
        {
          label: t("rows.restaurant.book"),
          href: "/booking?type=restaurant",
          primary: true,
        },
      ],
      reverse: false,
      tinted: true,
    },
    {
      title: t("rows.catering.title"),
      image: {
        src: "/photos/home/catering.jpg",
        alt: t("rows.catering.alt"),
        width: 491,
        height: 466,
      },
      paragraphs: [t("rows.catering.p1")],
      ctas: [{ label: tc("learnMore"), href: "/catering" }],
      reverse: true,
      tinted: false,
    },
    {
      title: t("rows.housing.title"),
      image: {
        src: "/photos/home/housing-entree.jpg",
        alt: t("rows.housing.alt"),
        width: 1000,
        height: 1000,
      },
      paragraphs: [t("rows.housing.p1")],
      ctas: [
        {
          label: tc("learnMore"),
          href: "https://www.leclosdupetitsaintthomas.com/",
          external: true,
        },
      ],
      reverse: false,
      tinted: true,
    },
  ];

  return (
    <>
      <JsonLd data={[restaurantSchema(locale), websiteSchema(locale)]} />
      <HomeHero />
      <FeatureCards />
      {ROWS.map((row) => (
        <FeatureRow key={row.title} {...row} />
      ))}
      <ReservationFormSection />
    </>
  );
}
