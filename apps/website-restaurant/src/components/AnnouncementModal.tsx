"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { usePublicAnnouncement } from "@lpst/api-hooks/announcement";

/**
 * Site-wide announcement modal (App Router). Modern, Ant-free replacement for
 * the legacy LPSTModal — reuses the same `usePublicAnnouncement` hook and renders
 * the rich-text content. Shown once per load when an announcement is active.
 */
export function AnnouncementModal() {
  const t = useTranslations("common");
  const { announcement, isLoading } = usePublicAnnouncement();
  // Derive visibility from the (async) announcement + a local dismiss flag —
  // no setState-in-effect needed for opening.
  const [dismissed, setDismissed] = useState(false);
  const open = !!announcement?.active && !dismissed;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDismissed(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (isLoading || !announcement?.active) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDismissed(true)}
            aria-hidden
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={announcement.title ?? t("announcement")}
            className="relative z-10 w-full max-w-lg bg-cream p-8 shadow-xl md:p-10"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              type="button"
              aria-label={t("close")}
              onClick={() => setDismissed(true)}
              className="absolute right-4 top-4 flex size-8 items-center justify-center text-foreground/60 transition-colors hover:text-foreground"
            >
              <X className="size-5" />
            </button>
            {announcement.title && (
              <h2 className="mb-4 pr-8 font-serif text-2xl italic text-primary md:text-3xl">
                {announcement.title}
              </h2>
            )}
            <div
              className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80 [&_a]:text-primary [&_a]:underline [&_h1]:font-serif [&_h2]:font-serif [&_li]:mb-1 [&_p]:mb-3 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: announcement.content || "" }}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
