"use client";

import { useTranslations } from "next-intl";
import { usePublicMenu } from "@lpst/api-hooks/menu";
import { PdfDocument } from "@/components/PdfDocument";

export function TakeawayViewer() {
  const t = useTranslations("takeaway");
  const { menu, isLoading, isError } = usePublicMenu("takeaway");

  if (isLoading)
    return (
      <div className="bg-primary px-6 py-16 text-center font-barlow text-white">
        {t("viewer.loading")}
      </div>
    );

  if (isError || !menu || !menu.pdfUrl)
    return (
      <div className="bg-primary px-6 py-16 text-center font-barlow text-white">
        {t("viewer.unavailable")}
      </div>
    );

  return <PdfDocument pdf={menu.pdfUrl} />;
}
