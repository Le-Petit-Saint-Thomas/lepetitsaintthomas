import { localeAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legalPageTerms" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/terms-conditions") };
}

// TODO(content): confirm full CGV / contrat de location with owner (source: PDF).
export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legalPageTerms");

  const intro = t("intro");

  const sections: LegalSection[] = [
    {
      title: t("paymentTitle"),
      blocks: [{ kind: "p", text: t("payment") }],
    },
    {
      title: t("depositTitle"),
      blocks: [{ kind: "p", text: t("deposit") }],
    },
    {
      title: t("checkinTitle"),
      blocks: [{ kind: "p", text: t("checkin") }],
    },
    {
      title: t("cancellationTitle"),
      blocks: [{ kind: "p", text: t("cancellation") }],
    },
  ];

  return (
    <>
      <Nav />
      <LegalPage title={t("title")} lastUpdate={t("lastUpdate")} intro={intro} sections={sections} />
      <Footer />
    </>
  );
}
