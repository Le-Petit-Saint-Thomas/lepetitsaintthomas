import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingSection } from "@/components/BookingSection";

export const metadata: Metadata = {
  title: "Réserver une table",
  description:
    "Réservez votre table au restaurant gastronomique Le Petit Saint Thomas à La Garnache, en Vendée.",
};

export default function BookingPage() {
  return (
    <Suspense>
      <BookingSection />
    </Suspense>
  );
}
