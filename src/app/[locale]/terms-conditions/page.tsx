import { localeAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legalPageTerms" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: localeAlternates(locale, "/terms-conditions"),
  };
}

export default async function CGVPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legalPageTerms");
  const sections = t.raw("sections") as LegalSection[];

  return (
    <>
      <Nav />
      <LegalPage
        title={t("title")}
        lastUpdate={t("lastUpdateDate")}
        intro={t("intro")}
        sections={sections}
      />
      <Footer />
    </>
  );
}
