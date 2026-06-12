import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { PdfDocument } from "@/components/PdfDocument";

export const metadata: Metadata = {
  title: "Galerie photos",
  description:
    "Galerie photos du restaurant Le Petit Saint Thomas : nos plats, notre cadre et nos événements en Vendée.",
};

export default function PhotosPage() {
  return (
    <>
      <PageHeader title="Galerie photos" />
      <PdfDocument pdf="/pdf/photos.pdf" />
    </>
  );
}
