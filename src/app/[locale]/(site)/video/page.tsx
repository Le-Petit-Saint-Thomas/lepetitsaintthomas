import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader";
import { PdfDocument } from "@/components/PdfDocument";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "video" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: buildAlternates(locale, "/video"),
  };
}

export default async function VideoPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("video");

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("meta.title"), path: "/video" }]}
      />
      <PageHeader title={t("header.title")}>{t("header.subtitle")}</PageHeader>
      <PdfDocument pdf="/pdf/cooking-university.pdf" />
    </>
  );
}
