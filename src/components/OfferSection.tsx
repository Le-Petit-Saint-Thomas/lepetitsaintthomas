"use client";

import { LPSTOffer, LPSTOfferType } from "@/components/offer";

/** Gift-card grid (PayPal). The offer/PayPal components use no Ant Design. */
export function OfferSection({ offers }: { offers: LPSTOfferType[] }) {
  return <LPSTOffer offers={offers} />;
}
