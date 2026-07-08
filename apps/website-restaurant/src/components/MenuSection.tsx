"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MenuViewer } from "@/components/MenuViewer";
import { TakeawayViewer } from "@/components/TakeawayViewer";
import { cn } from "@lpst/shared-ui/utils";

type MenuTab = "menu" | "takeaway";

/**
 * Menu page: terracotta header with a toggle between the regular/seasonal menus
 * and the takeaway menu, mirroring BookingSection's segmented control. The
 * selected viewer renders below; the inactive one is unmounted (each fetches
 * its own PDFs via SWR on mount).
 */
export function MenuSection() {
  const t = useTranslations("menu");
  const [tab, setTab] = useState<MenuTab>("menu");

  const toggle = (active: boolean) =>
    cn(
      "flex w-full flex-col border px-6 py-3 text-center font-barlow text-xs font-semibold uppercase leading-snug tracking-[0.14em] transition-colors duration-300",
      active
        ? "border-white bg-white text-primary"
        : "border-white text-white hover:bg-white hover:text-primary",
    );

  return (
    <>
      <section className="bg-primary text-white">
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-5 pb-12 pt-28 text-center md:pt-36">
          <h1 className="font-serif text-[44px] italic leading-[1.05] md:text-[64px]">
            {t("section.title")}
          </h1>
          <p className="font-barlow text-sm font-light">
            {t("section.selectMenu")}
          </p>
          <div
            className="grid w-full gap-3 sm:grid-cols-2"
            role="tablist"
            aria-label={t("section.selectMenu")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "menu"}
              onClick={() => setTab("menu")}
              className={toggle(tab === "menu")}
            >
              {t("section.tabMenuLine1")}
              <span className="lowercase">{t("section.tabMenuLine2")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "takeaway"}
              onClick={() => setTab("takeaway")}
              className={toggle(tab === "takeaway")}
            >
              {t("section.tabTakeawayLine1")}
              <span className="lowercase">{t("section.tabTakeawayLine2")}</span>
            </button>
          </div>
        </div>
      </section>

      {tab === "menu" ? <MenuViewer /> : <TakeawayViewer />}
    </>
  );
}
