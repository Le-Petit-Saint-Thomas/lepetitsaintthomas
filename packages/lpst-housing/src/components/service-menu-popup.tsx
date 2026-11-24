'use client';

import { motion, useReducedMotion } from 'framer-motion';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { MxpSlideUnderline } from '@/components/slide-underline';
import { useScrollLock } from '@/components/smooth-scroll-provider';

const EASE = [0.16, 1, 0.3, 1] as const;

const ServiceMenuPopup = ({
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
}) => {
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

  const beginClose = useCallback(() => {
    if (reduce) {
      onCloseRef.current();

      return;
    }

    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
    }

    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setClosing(false);
      onCloseRef.current();
    }, 300);
  }, [reduce]);

  useEffect(() => {
    if (!open) {
      return;
    }

    lock();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        beginClose();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);

      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
      }

      unlock();
    };
  }, [open, lock, unlock, beginClose]);

  // Both early returns sit AFTER every hook above so hook order stays identical
  // between server and client.
  if (typeof document === 'undefined' || !open) {
    return null;
  }

  return createPortal(
    <motion.dialog
      open
      className="fixed inset-0 z-[120] m-0 flex h-full max-h-none w-full max-w-none items-start justify-center border-0 bg-transparent p-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: closing ? 0 : 1 }}
      transition={{ duration: 0.3, ease: EASE }}
      aria-modal="true"
      aria-label={title}
    >
      {/* Backdrop — click to dismiss; touch-action:none so dragging the
          backdrop never leaks to the page behind it. */}
      <button
        type="button"
        aria-label={closeLabel}
        onClick={beginClose}
        className="bg-ink/75 absolute inset-0 cursor-default"
        style={{ touchAction: 'none' }}
      />

      {/* Scroll panel — square cream sheet on a dimmed backdrop (matches the
          Nav slide-out menu: bg-cream, sharp corners, hairline rules — no disc,
          no generic drop-shadow). `.service-menu-scroll` is what the Lenis
          prevent predicate looks for to route the gesture to native scroll while
          the page is locked; overscroll-contain holds the edges. */}
      <motion.div
        className="service-menu-scroll bg-cream relative z-[1] my-[3vh] flex max-h-[94vh] w-[calc(100%-28px)] max-w-[560px] flex-col overflow-y-auto overscroll-contain"
        initial={{ scale: reduce ? 1 : 0.985, y: reduce ? 0 : 28 }}
        animate={{
          scale: closing && !reduce ? 0.985 : 1,
          y: closing && !reduce ? 28 : 0,
        }}
        transition={{ duration: 0.42, ease: EASE }}
      >
        {/* Header — serif title + hairline "×", on a pinned cream bar with a
            bottom rule (the site's editorial divider, border-ink/15). */}
        <div className="border-ink/15 bg-cream sticky top-0 z-[2] flex items-center justify-between gap-[20px] border-b px-[20px] py-[16px] md:px-[28px] md:py-[18px]">
          <h3 className="text-ink font-serif text-[22px] leading-[24px] font-normal tracking-[-0.02em] md:text-[28px] md:leading-[30px]">
            {title}
          </h3>
          <motion.button
            type="button"
            onClick={beginClose}
            aria-label={closeLabel}
            initial="rest"
            animate="rest"
            whileHover="hover"
            whileTap={{ scale: 0.9 }}
            className="text-ink flex h-[28px] w-[28px] shrink-0 items-center justify-center"
          >
            {/* Hairline "×" that spins a quarter-turn and brightens on hover,
                on the site's signature easing (same curve as the Nav burger).
                Variant propagates from the parent button's whileHover. */}
            <motion.svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1}
              strokeLinecap="square"
              aria-hidden
              className="h-[22px] w-[22px] origin-center"
              variants={{
                hover: { opacity: 1, rotate: 90 },
                rest: { opacity: 0.8, rotate: 0 },
              }}
              transition={{ duration: 0.45, ease: EASE }}
            >
              <line x1="5" y1="5" x2="19" y2="19" />
              <line x1="19" y1="5" x2="5" y2="19" />
            </motion.svg>
          </motion.button>
        </div>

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
    </motion.dialog>,
    document.body
  );
};

/**
 * "Voir plus" trigger + the menu popup it opens. Self-contained so a service
 * card only needs <ServiceMenuTrigger images={service.detailImages} … />.
 * The popup shows the printed services-menu page(s) for the active locale
 * (the locale is already baked into `images` by the per-locale content file).
 */
export const ServiceMenuTrigger = ({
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
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={
          className ??
          'text-cream inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px] lg:leading-[14px]'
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
};
