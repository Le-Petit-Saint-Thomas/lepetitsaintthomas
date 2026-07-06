"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

// Route-segment error boundary (must be a Client Component).
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("error");

  useEffect(() => {
    // Surface to the console / monitoring; digest links to the server log.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center gap-[24px] bg-cream px-[14px] text-center text-ink">
      <h1 className="font-serif text-[32px] leading-[32px] md:text-[48px] md:leading-[48px]">
        {t("title")}
      </h1>
      <p className="max-w-[480px] font-sans text-[14px] leading-[19.6px] tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
        {t("body")}
      </p>
      <div className="flex items-center gap-[24px]">
        <button
          type="button"
          onClick={() => reset()}
          className="cursor-pointer font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t("retry")}</MxpSlideUnderline>
        </button>
        <Link
          href="/"
          className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t("home")}</MxpSlideUnderline>
        </Link>
      </div>
    </main>
  );
}
