"use client";

import "@ant-design/v5-patch-for-react-19";
import "dayjs/locale/fr";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ConfigProvider } from "antd";
import frFR from "antd/locale/fr_FR";
import { LPSTRestaurantReservationForm } from "@/components/form/restaurantReservationForm";
import { LPSTCateringReservationForm } from "@/components/form/cateringReservationForm";
import { cn } from "@/lib/utils";

type FormType = "restaurant" | "catering";

/**
 * Booking page: terracotta header + form toggle, then the reused Ant
 * reservation forms (restaurant / catering) wrapped in a French ConfigProvider.
 * The initial form is read from the `?type=` query param, as on the legacy page.
 */
export function BookingSection() {
  const params = useSearchParams();
  const initial =
    params?.get("type") === "catering" ? "catering" : "restaurant";
  const [formType, setFormType] = useState<FormType>(initial);

  const toggle = (active: boolean) =>
    cn(
      "flex w-full flex-col border px-6 py-3 text-center font-barlow text-xs font-semibold uppercase leading-snug tracking-[0.14em] transition-colors duration-300",
      active
        ? "border-white bg-white text-primary"
        : "border-white text-white hover:bg-white hover:text-primary"
    );

  return (
    <ConfigProvider locale={frFR} theme={{ token: { colorPrimary: "#cf6429" } }}>
      <section className="bg-primary text-white">
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-5 pb-12 pt-28 text-center md:pt-36">
          <h1 className="font-serif text-[44px] italic leading-[1.05] md:text-[64px]">
            Réservations &amp; Devis
          </h1>
          <p className="font-barlow text-sm font-light">
            Sélectionnez le formulaire de votre choix :
          </p>
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setFormType("restaurant")}
              className={toggle(formType === "restaurant")}
            >
              Réserver
              <span className="lowercase">une table au restaurant</span>
            </button>
            <button
              type="button"
              onClick={() => setFormType("catering")}
              className={toggle(formType === "catering")}
            >
              Devis sur-mesure
              <span className="lowercase">prestations traiteur</span>
            </button>
          </div>
          <p className="font-barlow text-sm font-light">
            Pour toutes autres demandes, contactez-nous au{" "}
            <a href="tel:+330251490599" className="font-medium underline-offset-2 hover:underline">
              02 51 49 05 99
            </a>{" "}
            ou par mail{" "}
            <a
              href="mailto:reservationssaintthomas@gmail.com"
              className="font-medium underline-offset-2 hover:underline"
            >
              reservationssaintthomas@gmail.com
            </a>
          </p>
        </div>
      </section>

      {formType === "restaurant" ? (
        <LPSTRestaurantReservationForm />
      ) : (
        <LPSTCateringReservationForm />
      )}
    </ConfigProvider>
  );
}
