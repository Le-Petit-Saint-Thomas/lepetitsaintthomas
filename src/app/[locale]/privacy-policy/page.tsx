import { localeAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legalPagePrivacy" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/privacy-policy") };
}

// TODO(content): confirm full legal text / RGPD with owner.
export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legalPagePrivacy");

  const intro = t("intro");

  const sections: LegalSection[] = [
    {
      title: t("editorTitle"),
      blocks: [{ kind: "p", text: t("editor") }],
    },
    {
      title: t("hostTitle"),
      blocks: [{ kind: "p", text: t("host") }],
    },
    {
      title: t("photosTitle"),
      blocks: [{ kind: "p", text: t("photos") }],
    },
  ];

  return (
    <>
      <Nav />
      <LegalPage title={t("title")} lastUpdate={t("lastUpdateDate")} intro={intro} sections={sections} />
      <Footer />
    </>
  );
}
