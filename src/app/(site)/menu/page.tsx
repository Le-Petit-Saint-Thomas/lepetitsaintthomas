import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { MenuViewer } from "@/components/MenuViewer";

export const metadata: Metadata = {
  title: "La Carte",
  description:
    "Parcourez la carte du restaurant Le Petit Saint Thomas : une cuisine de saison, 100% fait-maison à partir de produits locaux.",
};

export default function MenuPage() {
  return (
    <>
      <PageHeader title="Notre carte">
        Les menus et choix à la carte de cette saison. Pour toute demande
        spécifique, merci de nous contacter directement.
      </PageHeader>
      <MenuViewer />
    </>
  );
}
