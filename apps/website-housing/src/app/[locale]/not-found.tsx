import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

// Localized 404. Rendered within the [locale] layout, so the active locale is
// already set; getTranslations() reads it from the request config.
export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <>
      <Nav />
      <main className="flex min-h-screen w-full flex-col items-center justify-center gap-[24px] bg-cream px-[14px] text-center text-ink">
        <p className="font-serif text-[96px] leading-[88px] md:text-[160px] md:leading-[144px]">404</p>
        <h1 className="font-serif text-[32px] leading-[32px] md:text-[48px] md:leading-[48px]">
          {t("title")}
        </h1>
        <p className="max-w-[480px] font-sans text-[14px] leading-[19.6px] tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
          {t("body")}
        </p>
        <Link
          href="/"
          className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t("cta")}</MxpSlideUnderline>
        </Link>
      </main>
      <Footer />
    </>
  );
}
