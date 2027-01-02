import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import { sanitizeAnnouncementHtml } from '@/lib/sanitize-html';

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

  if (typeof value.active !== 'boolean') {
    return false;
  }

  if (
    'title' in value &&
    value.title !== undefined &&
    typeof value.title !== 'string'
  ) {
    return false;
  }

  if (
    'content' in value &&
    value.content !== undefined &&
    typeof value.content !== 'string'
  ) {
    return false;
  }

  return true;
};

let dismissedInSession = false;

const isCookieModalVisible = (): boolean => {
  if (typeof document === 'undefined') {
    return false;
  }

  const { classList } = document.documentElement;

  return (
    classList.contains('show--consent') ||
    classList.contains('show--preferences')
  );
};

export const AnnouncementModal = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'common');
  const [announcement, setAnnouncement] =
    useState<PublicAnnouncementData | null>(null);
  const [dismissed, setDismissed] = useState(dismissedInSession);
  const [cookieModalOpen, setCookieModalOpen] = useState(isCookieModalVisible);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const dismiss = useCallback(() => {
    dismissedInSession = true;
    setDismissed(true);
  }, []);

  useEffect(() => {
    const sync = () => {
      setCookieModalOpen(isCookieModalVisible());
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributeFilter: ['class'],
      attributes: true,
    });

    window.addEventListener('cc:onModalShow', sync);
    window.addEventListener('cc:onModalHide', sync);

    return () => {
      observer.disconnect();
      window.removeEventListener('cc:onModalShow', sync);
      window.removeEventListener('cc:onModalHide', sync);
    };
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

  const open = announcement?.active === true && !dismissed && !cookieModalOpen;

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeBtnRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.__lpstScrollLock?.lock();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      window.__lpstScrollLock?.unlock();
      previousFocusRef.current?.focus();
    };
  }, [dismiss, open]);

  const sanitizedHtml = useMemo(
    () => sanitizeAnnouncementHtml(announcement?.content ?? ''),
    [announcement?.content]
  );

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
            data-lenis-prevent
            className="bg-cream text-foreground relative z-10 m-0 max-h-[85svh] w-full max-w-lg overflow-y-auto border-0 p-8 shadow-xl md:p-10"
            initial={{ opacity: 0, scale: 0.98, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 12 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              ref={closeBtnRef}
              type="button"
              aria-label={t('close')}
              onClick={dismiss}
              className="text-foreground/60 hover:text-foreground absolute top-2 right-2 flex size-11 items-center justify-center transition-colors"
            >
              <X className="size-5" />
            </button>
            <div lang={locale === 'en' ? 'fr' : undefined}>
              {announcement.title ? (
                <h2 className="text-primary mb-4 pr-10 font-serif text-2xl italic md:text-3xl">
                  {announcement.title}
                </h2>
              ) : null}
              <div
                className="font-barlow text-foreground/80 [&_a]:text-primary text-[15px] leading-relaxed font-light [&_a]:underline [&_h1]:font-serif [&_h2]:font-serif [&_li]:mb-1 [&_p]:mb-3 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
              />
            </div>
          </motion.dialog>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
