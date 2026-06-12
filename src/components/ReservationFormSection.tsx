"use client";

// Reuses the existing Ant Design reservation form verbatim (same fields, same
// booking behaviour) on the modernized homepage. The App Router tree has no
// global Ant ConfigProvider (that lives in the legacy pages/_app.tsx), so we
// re-provide the French locale + terracotta primary here, plus the React 19
// compatibility patch and the French dayjs locale the form relies on.
import "@ant-design/v5-patch-for-react-19";
import "dayjs/locale/fr";

import { ConfigProvider } from "antd";
import frFR from "antd/locale/fr_FR";
import { LPSTRestaurantReservationForm } from "@/components/form/restaurantReservationForm";

export function ReservationFormSection() {
  return (
    <ConfigProvider locale={frFR} theme={{ token: { colorPrimary: "#cf6429" } }}>
      <LPSTRestaurantReservationForm />
    </ConfigProvider>
  );
}
