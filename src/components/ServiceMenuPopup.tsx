"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { useScrollLock } from "@/components/SmoothScrollProvider";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * "Voir plus" trigger + the menu popup it opens. Self-contained so a service
 * card only needs <ServiceMenuTrigger images={service.detailImages} … />.
 * The popup shows the printed services-menu page(s) for the active locale
 * (the locale is already baked into `images` by the per-locale content file).
 */
export function ServiceMenuTrigger({
  images,
  title,
  label,
  closeLabel,
  className,
}: {
  images: string[];
  title: string;
  label: string;
  closeLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={
          className ??
          "inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[14px] lg:leading-[14px]"
        }
      >
        <MxpSlideUnderline>{label}</MxpSlideUnderline>
      </button>
      <ServiceMenuPopup
        open={open}
        onClose={() => setOpen(false)}
        images={images}
        title={title}
        closeLabel={closeLabel}
      />
    </>
  );
}

function ServiceMenuPopup({
  open,
  onClose,
  images,
  title,
  closeLabel,
}: {
  open: boolean;
  onClose: () => void;
  images: string[];
  title: string;
  closeLabel: string;
}) {
  const { lock, unlock } = useScrollLock();
  const reduce = useReducedMotion();
  // Keep the latest onClose without re-running the lock effect on every render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // `closing` plays the exit animation while `open` is still true; the unmount
  // (onClose) is then fired on a timer matched to the fade-out. This gives a
  // real enter AND exit animation without AnimatePresence (which, inside a
  // portal, animated the exit but never unmounted the node) and without relying
  // on framer's onAnimationComplete (which didn't fire reliably here).
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beginClose = () => {
    if (reduce) {
      onCloseRef.current();
      return;
    }
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setClosing(false);
      onCloseRef.current();
    }, 300);
  };

  useEffect(() => {
    if (!open) return;
    lock();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") beginClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (closeTimer.current) clearTimeout(closeTimer.current);
      unlock();
    };
    // beginClose/reduce are stable enough for this open-scoped listener.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lock, unlock]);

  // Both early returns sit AFTER every hook above so hook order stays identical
  // between server and client.
  if (typeof document === "undefined" || !open) return null;

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[120] flex items-start justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: closing ? 0 : 1 }}
      transition={{ duration: 0.3, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Backdrop — click to dismiss; touch-action:none so dragging the
          backdrop never leaks to the page behind it. */}
      <button
        type="button"
        aria-label={closeLabel}
        onClick={beginClose}
        className="absolute inset-0 cursor-default bg-ink/80 backdrop-blur-sm"
        style={{ touchAction: "none" }}
      />

      {/* Close — thin 1px line "×" in a cream disc, matching the site's hairline
          icon language (Nav burger / FAQ +/− are all 1px strokes). Pinned to the
          viewport corner so it never scrolls with the menu. */}
      <button
        type="button"
        onClick={beginClose}
        aria-label={closeLabel}
        className="absolute right-[16px] top-[16px] z-[3] flex h-[40px] w-[40px] items-center justify-center rounded-full bg-cream text-ink shadow-md transition-colors duration-300 hover:bg-cream-2"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="square" aria-hidden className="h-[18px] w-[18px]">
          <line x1="5" y1="5" x2="19" y2="19" />
          <line x1="19" y1="5" x2="5" y2="19" />
        </svg>
      </button>

      {/* Scroll panel — `.service-menu-scroll` is what the Lenis prevent
          predicate looks for to route the gesture to native scroll while the
          page is locked; overscroll-contain holds the edges. */}
      <motion.div
        className="service-menu-scroll relative z-[1] my-[3vh] flex max-h-[94vh] w-[calc(100%-28px)] max-w-[560px] flex-col overflow-y-auto overscroll-contain rounded-[2px] bg-cream shadow-2xl"
        initial={{ y: reduce ? 0 : 28, scale: reduce ? 1 : 0.985 }}
        animate={{
          y: closing && !reduce ? 28 : 0,
          scale: closing && !reduce ? 0.985 : 1,
        }}
        transition={{ duration: 0.42, ease: EASE }}
      >
        {images.map((src) => (
          <Image
            key={src}
            src={src}
            alt={title}
            width={1241}
            height={1755}
            sizes="(min-width: 600px) 560px, 100vw"
            className="h-auto w-full"
          />
        ))}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
