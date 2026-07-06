import { setRequestLocale, getTranslations } from "next-intl/server";
import { LegalLayout, LegalSection } from "@/components/Legal";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAlternates } from "@/config/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "cgv" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildAlternates(locale, "/cgv"),
  };
}

export default async function CgvPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("cgv");

  return (
    <LegalLayout title={t("title")}>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t("metaTitle"), path: "/cgv" }]}
      />
      <LegalSection title={t("restaurant.title")}>
        <p>{t("restaurant.p1")}</p>
        <p>
          <strong>{t("restaurant.paymentLabel")}</strong>{" "}
          {t("restaurant.paymentValue")}
        </p>
      </LegalSection>

      <LegalSection title={t("catering.title")}>
        <p>{t("catering.p1")}</p>
      </LegalSection>

      <LegalSection title={t("disputes.title")}>
        <p>
          {t("disputes.p1Before")}
          <a
            href="https://ec.europa.eu/consumers/odr/main/index.cfm?event=main.home2.show&lng=FR"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("disputes.linkLabel")}
          </a>
          {t("disputes.p1After")}
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
