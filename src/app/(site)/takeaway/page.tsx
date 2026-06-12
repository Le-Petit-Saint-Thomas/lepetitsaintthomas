import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { TakeawayViewer } from "@/components/TakeawayViewer";

export const metadata: Metadata = {
  title: "Vente à emporter",
  description:
    "La vente à emporter du Petit Saint Thomas : notre cuisine gastronomique fait-maison à savourer chez vous, en Vendée.",
};

export default function TakeawayPage() {
  return (
    <>
      <PageHeader title="Plats à emporter">
        Notre cuisine fait-maison à savourer chez vous. Disponible sur
        réservation au 02 51 49 05 99.
      </PageHeader>
      <TakeawayViewer />
    </>
  );
}
