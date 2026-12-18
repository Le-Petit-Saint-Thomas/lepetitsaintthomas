import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';

interface PublicAnnouncementData {
  readonly active: boolean;
  readonly content?: string;
  readonly title?: string;
}

const isAnnouncementPayload = (
  value: unknown
): value is PublicAnnouncementData => {
  if (typeof value !== 'object' || value === null || !('active' in value)) {
    return false;
  }

  return typeof value.active === 'boolean';
};

let dismissedInSession = false;

export const AnnouncementModal = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'common');
  const [announcement, setAnnouncement] =
    useState<PublicAnnouncementData | null>(null);
  const [dismissed, setDismissed] = useState(dismissedInSession);

  const dismiss = useCallback(() => {
    dismissedInSession = true;
    setDismissed(true);
  }, []);

  useEffect(() => {
    if (dismissedInSession) {
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch('/api/announcement');

        if (!res.ok) {
          return;
        }

        const data: unknown = await res.json();

        if (!cancelled && isAnnouncementPayload(data) && data.active) {
          setAnnouncement(data);
        }
      } catch {
        // Announcement banner is non-critical; silently omit when API is unreachable.
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const open = announcement?.active === true && !dismissed;

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss, open]);

  if (!announcement?.active) {
    return null;
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <div
            className="absolute inset-0 bg-black/50"
            onClick={dismiss}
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
              onClick={dismiss}
              className="text-foreground/60 hover:text-foreground absolute top-4 right-4 flex size-8 items-center justify-center transition-colors"
            >
              <X className="size-5" />
            </button>
            {announcement.title ? (
              <h2 className="text-primary mb-4 pr-8 font-serif text-2xl italic md:text-3xl">
                {announcement.title}
              </h2>
            ) : null}
            <div
              className="font-barlow text-foreground/80 [&_a]:text-primary text-[15px] leading-relaxed font-light [&_a]:underline [&_h1]:font-serif [&_h2]:font-serif [&_li]:mb-1 [&_p]:mb-3 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: announcement.content ?? '' }}
            />
          </motion.dialog>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
