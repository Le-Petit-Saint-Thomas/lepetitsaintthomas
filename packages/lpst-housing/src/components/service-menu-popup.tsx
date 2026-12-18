import { motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { MxpSlideUnderline } from '@/components/slide-underline';
import { lockPageScroll, unlockPageScroll } from '@/lib/scroll-lock';

const EASE = [0.16, 1, 0.3, 1] as const;

const ServiceMenuPopup = ({
  open,
  onClose,
  images,
  title,
  closeLabel,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly images: readonly string[];
  readonly title: string;
  readonly closeLabel: string;
}) => {
  const reduce = useReducedMotion();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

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

    lockPageScroll();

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

      unlockPageScroll();
    };
  }, [open, beginClose]);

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
      <button
        type="button"
        aria-label={closeLabel}
        onClick={beginClose}
        className="bg-ink/75 absolute inset-0 cursor-default"
        style={{ touchAction: 'none' }}
      />

      <motion.div
        className="service-menu-scroll bg-cream relative z-[1] my-[3vh] flex max-h-[94vh] w-[calc(100%-28px)] max-w-[560px] flex-col overflow-y-auto overscroll-contain"
        initial={{ scale: reduce ? 1 : 0.985, y: reduce ? 0 : 28 }}
        animate={{
          scale: closing && !reduce ? 0.985 : 1,
          y: closing && !reduce ? 28 : 0,
        }}
        transition={{ duration: 0.42, ease: EASE }}
      >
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
          <img
            key={src}
            src={src}
            alt={title}
            width={1241}
            height={1755}
            loading="lazy"
            decoding="async"
            className="h-auto w-full"
          />
        ))}
      </motion.div>
    </motion.dialog>,
    document.body
  );
};

export const ServiceMenuTrigger = ({
  images,
  title,
  label,
  closeLabel,
  className,
}: {
  readonly images: readonly string[];
  readonly title: string;
  readonly label: string;
  readonly closeLabel: string;
  readonly className?: string;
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
