import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { PdfDocument } from "@/components/PdfDocument";

export const metadata: Metadata = {
  title: "Vidéo",
  description: "Découvrez le restaurant Le Petit Saint Thomas en vidéo.",
};

export default function VideoPage() {
  return (
    <>
      <PageHeader title="Nos recettes vidéo">
        Devenez votre propre chef à domicile avec nos vidéos filmées en
        partenariat avec Cooking University.
      </PageHeader>
      <PdfDocument pdf="/pdf/cooking-university.pdf" />
    </>
  );
}
