import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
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
      <div className="mx-auto max-w-screen-md px-5 pb-16 text-center md:pb-24">
        <p className="font-barlow text-[15px] font-light text-foreground/80">
          {t("takeawayCta.text")}
        </p>
        <Link
          href="/takeaway"
          className="relative mt-3 inline-flex font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100"
        >
          {t("takeawayCta.link")}
        </Link>
      </div>
    </>
  );
}
