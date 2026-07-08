"use client";

import Link from "next/link";
import Image from "next/image";
import { Toaster } from "sonner";
import { AuthProvider } from "@lpst/api-hooks/auth";

/**
 * Admin chrome — separate from the public marketing layout (no nav/footer/
 * smooth-scroll). Provides the auth context, a brand header and the toast host.
 * Fully Ant-free.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-cream">
        <header className="flex items-center justify-between border-b border-border bg-white px-5 py-3.5 md:px-8">
          <Link href="/" className="flex items-center gap-3">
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
          <a
            href="https://lepetitsaintthomas.com"
            className="font-barlow text-[11px] font-semibold uppercase tracking-[0.14em] text-primary transition-opacity hover:opacity-70"
          >
            Voir le site
          </a>
        </header>
        {children}
      </div>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            borderRadius: 0,
            fontFamily: "var(--font-barlow)",
          },
        }}
      />
    </AuthProvider>
  );
}
