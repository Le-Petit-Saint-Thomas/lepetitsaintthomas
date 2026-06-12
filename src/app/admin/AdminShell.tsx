"use client";

import "@ant-design/v5-patch-for-react-19";
import "dayjs/locale/fr";

import Link from "next/link";
import Image from "next/image";
import { ConfigProvider, App as AntApp } from "antd";
import frFR from "antd/locale/fr_FR";
import { AuthProvider } from "@/hooks/auth";

/**
 * Admin chrome — deliberately separate from the public marketing layout (no
 * nav/footer/smooth-scroll). Provides the auth context and a French Ant Design
 * ConfigProvider (terracotta primary) for the internal data tools.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ConfigProvider
        locale={frFR}
        theme={{
          token: {
            colorPrimary: "#cf6429",
            fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif",
            borderRadius: 0,
          },
        }}
      >
        <AntApp>
          <div className="min-h-screen bg-cream">
            <header className="flex items-center justify-between border-b border-border bg-white px-5 py-3.5 md:px-8">
              <Link href="/admin" className="flex items-center gap-3">
                <Image
                  src="/logos/logo-orange.svg"
                  alt="Le Petit Saint Thomas"
                  width={160}
                  height={40}
                  className="h-7 w-auto"
                />
                <span className="hidden font-barlow text-[11px] font-semibold uppercase tracking-[0.18em] text-foreground/50 sm:inline">
                  Administration
                </span>
              </Link>
              <Link
                href="/"
                className="font-barlow text-[11px] font-semibold uppercase tracking-[0.14em] text-primary transition-opacity hover:opacity-70"
              >
                Voir le site
              </Link>
            </header>
            {children}
          </div>
        </AntApp>
      </ConfigProvider>
    </AuthProvider>
  );
}
