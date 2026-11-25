'use client';

import { useTurnstile } from 'lpst-ui/components/turnstile';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { useCreateNewsletterSubscription } from '@/hooks/newsletter-subscription/newsletter-subscription';

const EMAIL_RE = /^\w+(?:[.-]?\w+)*@\w+(?:[.-]?\w+)*(?:\.\w{2,3})+$/u;

/**
 * Modern (non-Ant) newsletter form for the App Router footer. Reuses the same
 * `useCreateNewsletterSubscription` mutation as the legacy footer so behaviour
 * and the backend contract are unchanged.
 */
export const NewsletterSignup = () => {
  const t = useTranslations('newsletter');

  const { createNewsletterSubscription, isMutating } =
    useCreateNewsletterSubscription();

  // Invisible unless Cloudflare wants the visitor to act; off without a site key.
  const turnstile = useTurnstile();

  const [email, setEmail] = useState('');

  const [status, setStatus] = useState<'idle' | 'ok' | 'error' | 'invalid'>(
    'idle'
  );

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!EMAIL_RE.test(email)) {
      setStatus('invalid');

      return;
    }

    let sent = false;

    try {
      await createNewsletterSubscription({
        email,
        turnstileToken: turnstile.token,
      });
      sent = true;
    } catch {
      // A refused bot check (403) lands here too.
      sent = false;
    }

    // A token is good for one submission.
    turnstile.reset();

    if (sent) {
      setStatus('ok');
      setEmail('');
    } else {
      setStatus('error');
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
      {/* Visually hidden but present in the DOM so the field has a real <label>
          (the compact footer has no visible label by design). */}
      <label htmlFor="newsletter-email" className="sr-only">
        {t('ariaLabel')}
      </label>
      <input
        id="newsletter-email"
        name="email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);

          if (status !== 'idle') {
            setStatus('idle');
          }
        }}
        placeholder={t('placeholder')}
        className="border-cream/30 font-barlow text-cream placeholder:text-cream/50 focus:border-cream w-full border bg-transparent px-4 py-2.5 text-sm focus:outline-none"
      />
      {turnstile.widget}
      <button
        type="submit"
        disabled={isMutating}
        className="border-cream bg-cream font-barlow text-ink hover:text-cream border px-5 py-2.5 text-xs font-semibold tracking-[0.16em] uppercase transition-colors duration-300 hover:bg-transparent disabled:opacity-60"
      >
        {isMutating ? '…' : t('submit')}
      </button>
      {status === 'ok' && (
        <output className="font-barlow text-cream/80 text-xs">
          {t('success')}
        </output>
      )}
      {status === 'invalid' && (
        <p className="font-barlow text-cream text-xs" role="alert">
          {t('invalid')}
        </p>
      )}
      {status === 'error' && (
        <p className="font-barlow text-cream text-xs" role="alert">
          {t('error')}
        </p>
      )}
    </form>
  );
};
