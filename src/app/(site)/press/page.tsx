import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { PdfDocument } from "@/components/PdfDocument";

export const metadata: Metadata = {
  title: "Presse",
  description:
    "Le Petit Saint Thomas dans la presse : articles, récompenses et reconnaissances de notre restaurant gastronomique en Vendée.",
};

export default function PressPage() {
  return (
    <>
      <PageHeader title="On parle de nous">
        Articles, parutions télévisuelles et radio du Petit Saint Thomas.
      </PageHeader>
      <PdfDocument pdf="/pdf/press.pdf" />
    </>
  );
}
