"use client";

import { usePublicMenus } from "@/hooks/menu";
import { MenuType } from "@/types/menu";
import { PdfDocument } from "@/components/PdfDocument";

// Special menus first, then the regular menu. Takeaway has its own page.
const MENU_DISPLAY_ORDER: MenuType[] = [
  "valentine_day",
  "christmas",
  "new_year_eve",
  "menu",
];

function StatusBand({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-primary px-6 py-16 text-center font-barlow text-white">
      {children}
    </div>
  );
}

export function MenuViewer() {
  const { menus, isLoading, isError } = usePublicMenus();

  if (isLoading) return <StatusBand>Chargement des menus…</StatusBand>;
  if (isError)
    return (
      <StatusBand>
        Une erreur est survenue lors du chargement des menus.
      </StatusBand>
    );

  const sortedMenus = MENU_DISPLAY_ORDER.map((type) =>
    menus.find((m) => m.type === type)
  ).filter((m) => m && m.pdfUrl);

  if (sortedMenus.length === 0)
    return <StatusBand>Aucun menu disponible pour le moment.</StatusBand>;

  return (
    <>
      {sortedMenus.map((menu) => (
        <PdfDocument key={menu!.type} pdf={menu!.pdfUrl!} />
      ))}
    </>
  );
}
