import type { Metadata } from "next";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/PageHeader";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "shop" });
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    // Placeholder page (no real content yet) — keep it out of search results.
    robots: { index: false, follow: true },
  };
}

export default async function ShopPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("shop");

  return (
    <>
      <PageHeader title={t("header.title")} />
      <section className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-5 py-24 text-center">
        <p className="font-serif text-2xl italic text-foreground/80">
          {t("placeholder")}
        </p>
        <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/70">
          {t("intro")}
        </p>
        <Link
          href="/offer"
          className="inline-flex items-center justify-center border border-primary bg-primary px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
        >
          {t("cta")}
        </Link>
      </section>
    </>
  );
}
