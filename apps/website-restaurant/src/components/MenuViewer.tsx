"use client";

import { useTranslations } from "next-intl";
import { usePublicMenus } from "@lpst/api-hooks/menu";
import { MenuType } from "@lpst/api-hooks/types";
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
  const t = useTranslations("menu");
  const { menus, isLoading, isError } = usePublicMenus();

  if (isLoading) return <StatusBand>{t("viewer.loading")}</StatusBand>;
  if (isError) return <StatusBand>{t("viewer.error")}</StatusBand>;

  const sortedMenus = MENU_DISPLAY_ORDER.map((type) =>
    menus.find((m) => m.type === type)
  ).filter((m) => m && m.pdfUrl);

  if (sortedMenus.length === 0)
    return <StatusBand>{t("viewer.empty")}</StatusBand>;

  return (
    <>
      {sortedMenus.map((menu) => (
        <PdfDocument key={menu!.type} pdf={menu!.pdfUrl!} />
      ))}
    </>
  );
}
