"use client";

import { usePublicMenu } from "@/hooks/menu";
import { PdfDocument } from "@/components/PdfDocument";

export function TakeawayViewer() {
  const { menu, isLoading, isError } = usePublicMenu("takeaway");

  if (isLoading)
    return (
      <div className="bg-primary px-6 py-16 text-center font-barlow text-white">
        Chargement…
      </div>
    );

  if (isError || !menu || !menu.pdfUrl)
    return (
      <div className="bg-primary px-6 py-16 text-center font-barlow text-white">
        Le menu à emporter n&apos;est pas disponible pour le moment.
      </div>
    );

  return <PdfDocument pdf={menu.pdfUrl} />;
}
