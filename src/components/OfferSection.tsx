"use client";

import "@ant-design/v5-patch-for-react-19";

import { ConfigProvider } from "antd";
import frFR from "antd/locale/fr_FR";
import { LPSTOffer, LPSTOfferType } from "@/components/offer";

/** Reuses the legacy gift-card grid (PayPal) under a French ConfigProvider. */
export function OfferSection({ offers }: { offers: LPSTOfferType[] }) {
  return (
    <ConfigProvider locale={frFR} theme={{ token: { colorPrimary: "#cf6429" } }}>
      <LPSTOffer offers={offers} />
    </ConfigProvider>
  );
}
