'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { usePublicAnnouncement } from 'lpst-api-hooks/announcement';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

/**
 * Site-wide announcement modal (App Router). Modern, Ant-free replacement for
 * the legacy LPSTModal — reuses the same `usePublicAnnouncement` hook and renders
 * the rich-text content. Shown once per load when an announcement is active.
 */
export const AnnouncementModal = () => {
  const t = useTranslations('common');
  const { announcement, isLoading } = usePublicAnnouncement();
  // Derive visibility from the (async) announcement + a local dismiss flag —
  // no setState-in-effect needed for opening.
  const [dismissed, setDismissed] = useState(false);
  const open = !!announcement?.active && !dismissed;

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && setDismissed(true);

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (isLoading || !announcement?.active) {
    return null;
  }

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
          <motion.dialog
            open
            aria-modal="true"
            aria-label={announcement.title ?? t('announcement')}
            className="bg-cream text-foreground relative z-10 m-0 max-h-none w-full max-w-lg border-0 p-8 shadow-xl md:p-10"
            initial={{ opacity: 0, scale: 0.98, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 12 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              type="button"
              aria-label={t('close')}
              onClick={() => setDismissed(true)}
              className="text-foreground/60 hover:text-foreground absolute top-4 right-4 flex size-8 items-center justify-center transition-colors"
            >
              <X className="size-5" />
            </button>
            {announcement.title && (
              <h2 className="text-primary mb-4 pr-8 font-serif text-2xl italic md:text-3xl">
                {announcement.title}
              </h2>
            )}
            <div
              className="font-barlow text-foreground/80 [&_a]:text-primary text-[15px] leading-relaxed font-light [&_a]:underline [&_h1]:font-serif [&_h2]:font-serif [&_li]:mb-1 [&_p]:mb-3 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: announcement.content || '' }}
            />
          </motion.dialog>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
