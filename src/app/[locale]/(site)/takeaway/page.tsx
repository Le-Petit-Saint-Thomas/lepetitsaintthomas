import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader";
import { TakeawayViewer } from "@/components/TakeawayViewer";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "takeaway" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
  };
}

export default async function TakeawayPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("takeaway");

  return (
    <>
      <PageHeader title={t("header.title")}>{t("header.intro")}</PageHeader>
      <TakeawayViewer />
    </>
  );
}
