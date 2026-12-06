'use client';

import { useTurnstile } from 'lpst-ui/components/turnstile';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

type Status = 'idle' | 'submitting' | 'success' | 'error';

const FormField = ({
  label,
  name,
  type = 'text',
  textarea = false,
  autoComplete,
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  textarea?: boolean;
  autoComplete?: string;
  required?: boolean;
}) => (
  <label className="flex flex-col gap-2">
    <span className="sr-only">{label}</span>
    {textarea ? (
      <textarea
        name={name}
        placeholder={label}
        rows={5}
        required={required}
        className="border-ink/30 text-ink focus:border-ink h-[150px] resize-none border-b bg-transparent py-4 font-sans text-[16px] leading-[19.2px] transition-colors outline-none"
      />
    ) : (
      <input
        name={name}
        type={type}
        placeholder={label}
        autoComplete={autoComplete}
        required={required}
        className="border-ink/30 text-ink focus:border-ink border-b bg-transparent py-4 font-sans text-[16px] leading-[19.2px] transition-colors outline-none"
      />
    )}
  </label>
);

export const ContactForm = () => {
  const locale = useLocale();
  const tf = useTranslations('form');
  const tc = useTranslations('common');

  // Invisible unless Cloudflare wants the visitor to act; off without a site key.
  const turnstile = useTurnstile();
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (status === 'submitting') {
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);

    const payload = {
      email: String(data.get('email') ?? '').trim(),
      firstName: String(data.get('firstName') ?? '').trim(),
      lastName: String(data.get('lastName') ?? '').trim(),
      message: String(data.get('message') ?? '').trim(),
      phone: String(data.get('phone') ?? '').trim(),
      turnstileToken: turnstile.token,
    };

    if (
      !payload.firstName ||
      !payload.lastName ||
      !payload.email ||
      !payload.message
    ) {
      setStatus('error');
      setErrorMessage(tf('requiredError'));

      return;
    }

    setStatus('submitting');
    setErrorMessage('');

    let sent = false;

    try {
      const response = await fetch(`${API_URL}/contact`, {
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });

      // A refused bot check (403) is an error like any other.
      sent = response.ok;
    } catch {
      sent = false;
    }

    // A token is good for one submission.
    turnstile.reset();

    if (sent) {
      setStatus('success');
      form.reset();
    } else {
      setStatus('error');
      setErrorMessage(tf('errorBody'));
    }
  };

  if (status === 'success') {
    const restaurantBookUrl =
      locale === 'en'
        ? 'https://lepetitsaintthomas.com/en/booking'
        : 'https://lepetitsaintthomas.com/booking';

    return (
      <output className="flex flex-col gap-[18px]" aria-live="polite">
        <h3 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
          {tf('successTitle')}
        </h3>
        <p className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
          {tf('successBody')}
        </p>
        <div className="border-ink/15 flex flex-col gap-[10px] border-t pt-[16px]">
          <p className="text-cream-4 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
            {tf('successDiningCrossSell')}
          </p>
          <div className="flex flex-wrap gap-[20px]">
            <Link
              href="/sejour-gastronomique-vendee"
              className="text-ink inline-block w-fit font-sans text-[12px] leading-[13px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
            >
              <MxpSlideUnderline>{tf('successSynergyCta')}</MxpSlideUnderline>
            </Link>
            <a
              href={restaurantBookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink inline-block w-fit font-sans text-[12px] leading-[13px] font-semibold tracking-[-0.01em] uppercase lg:text-[14px]"
            >
              <MxpSlideUnderline>
                {tf('successRestaurantCta')}
              </MxpSlideUnderline>
            </a>
          </div>
        </div>
      </output>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full flex-col gap-[10px] md:gap-[30px]"
      aria-label={tf('contactFormAria')}
      noValidate
    >
      <div className="grid grid-cols-2 gap-[20px]">
        <FormField
          label={tf('firstName')}
          name="firstName"
          autoComplete="given-name"
          required
        />
        <FormField
          label={tf('lastName')}
          name="lastName"
          autoComplete="family-name"
          required
        />
      </div>
      <FormField
        label={tf('email')}
        name="email"
        type="email"
        autoComplete="email"
        required
      />
      <FormField
        label={tf('phone')}
        name="phone"
        type="tel"
        autoComplete="tel"
      />
      <FormField label={tf('message')} name="message" textarea required />

      {turnstile.widget}

      {status === 'error' && errorMessage ? (
        <p
          role="alert"
          aria-live="assertive"
          className="font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] text-[#9b2c2c] lg:text-[16px] lg:leading-[22.4px]"
        >
          {errorMessage}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === 'submitting'}
        className="text-ink mt-[20px] self-start font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] transition-opacity disabled:opacity-50 md:mt-[20px] md:text-[22px] md:leading-[24.2px] lg:mt-[30px] lg:text-[28px] lg:leading-[30.8px]"
      >
        <MxpSlideUnderline>
          {status === 'submitting' ? tf('sending') : tc('sendMessage')}
        </MxpSlideUnderline>
      </button>
    </form>
  );
};
