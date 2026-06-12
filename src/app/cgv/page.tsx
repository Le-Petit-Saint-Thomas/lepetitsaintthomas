import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { PdfDocument } from "@/components/PdfDocument";

export const metadata: Metadata = {
  title: "Conditions générales de vente",
  description: "Conditions générales de vente du Petit Saint Thomas.",
};

export default function CgvPage() {
  return (
    <>
      <PageHeader title="Conditions générales de vente" />
      <PdfDocument pdf="/pdf/cgv.pdf" />
    </>
  );
}
