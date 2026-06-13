import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader";
import { MenuViewer } from "@/components/MenuViewer";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "menu" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: buildAlternates(locale, "/menu"),
  };
}

export default async function MenuPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("menu");

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("meta.title"), path: "/menu" }]}
      />
      <PageHeader title={t("header.title")}>{t("header.intro")}</PageHeader>
      <MenuViewer />
    </>
  );
}
