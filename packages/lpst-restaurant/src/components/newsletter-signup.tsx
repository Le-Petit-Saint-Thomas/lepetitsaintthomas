import { useTurnstile } from 'lpst-ui/components/turnstile';
import { useState } from 'react';
import type { SubmitEvent } from 'react';

import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import { isEmail } from '@/lib/email';

interface NewsletterRequestBody {
  email: string;
  turnstileToken?: string;
}

export const NewsletterSignup = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'newsletter');
  const turnstile = useTurnstile();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [status, setStatus] = useState<'idle' | 'ok' | 'error' | 'invalid'>(
    'idle'
  );

  const onSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!isEmail(email)) {
      setStatus('invalid');

      return;
    }

    setSubmitting(true);
    let sent: boolean;

    const body: NewsletterRequestBody = {
      email: email.trim(),
    };

    if (turnstile.token) {
      body.turnstileToken = turnstile.token;
    }

    try {
      const response = await fetch('/api/newsletter', {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });

      sent = response.ok;
    } catch {
      sent = false;
    }

    setSubmitting(false);
    turnstile.reset();

    if (sent) {
      setStatus('ok');
      setEmail('');
    } else {
      setStatus('error');
    }
  };

  return (
    <form
      onSubmit={(e) => {
        void onSubmit(e);
      }}
      className="flex flex-col gap-2.5"
    >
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
        disabled={submitting}
        className="border-cream bg-cream font-barlow text-ink hover:text-cream border px-5 py-2.5 text-xs font-semibold tracking-[0.16em] uppercase transition-colors duration-300 hover:bg-transparent disabled:opacity-60"
      >
        {submitting ? '…' : t('submit')}
      </button>
      {status === 'ok' ? (
        <output className="font-barlow text-cream/80 text-xs">
          {t('success')}
        </output>
      ) : null}
      {status === 'invalid' ? (
        <p className="font-barlow text-cream text-xs" role="alert">
          {t('invalid')}
        </p>
      ) : null}
      {status === 'error' ? (
        <p className="font-barlow text-cream text-xs" role="alert">
          {t('error')}
        </p>
      ) : null}
    </form>
  );
};
