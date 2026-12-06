'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { FormEvent } from 'react';

import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';

const FieldLabel = ({
  label,
  required,
}: {
  label: string;
  required?: boolean;
}) => (
  <span className="text-ink font-sans text-[12px] leading-[16.8px] font-normal tracking-[-0.04em] lg:text-[14px] lg:leading-[19.6px]">
    {label}
    {required ? <span className="text-[#c0392b]">*</span> : null}
  </span>
);

const FormField = ({
  label,
  name,
  type = 'text',
  textarea = false,
  required = false,
  placeholder,
  autoComplete,
  textareaMinHeight,
  textareaRows = 2,
}: FieldProps) => {
  const sharedClassName =
    'border-b border-ink/30 bg-transparent px-0 py-4 font-sans text-[16px] font-normal leading-[19.2px] text-ink outline-none transition-colors placeholder:text-ink/40 focus:border-ink';

  return (
    <label className="flex flex-col">
      <FieldLabel label={label} required={required} />
      {textarea ? (
        <textarea
          name={name}
          required={required}
          placeholder={placeholder}
          rows={textareaRows}
          style={
            textareaMinHeight
              ? { minHeight: `${textareaMinHeight}px` }
              : undefined
          }
          className={`${sharedClassName} resize-none pt-4 pb-[15px]`}
        />
      ) : (
        <input
          name={name}
          type={type}
          required={required}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`${sharedClassName} h-[51px]`}
        />
      )}
    </label>
  );
};

const SelectField = ({
  label,
  name,
  options,
  required = false,
  placeholder,
}: {
  label: string;
  name: string;
  options: SelectOption[];
  required?: boolean;
  placeholder?: string;
}) => (
  <label className="flex flex-col gap-[10px]">
    <FieldLabel label={label} required={required} />
    <select
      name={name}
      required={required}
      defaultValue=""
      className="border-ink/30 text-ink focus:border-ink h-[51px] border-b bg-transparent px-0 py-4 font-sans text-[16px] leading-[19.2px] font-normal transition-colors outline-none"
    >
      <option value="" disabled>
        {placeholder ?? '…'}
      </option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  </label>
);

const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  // Static template — no real submit logic.
};

export const BookForm = () => {
  const content = getContent(useLocale());
  const t = useTranslations('form');
  const tc = useTranslations('common');

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t('bookingFormAria')}
      className="flex w-full flex-col gap-[20px] md:gap-[30px]"
    >
      <div className="grid grid-cols-2 gap-[20px] md:gap-[30px]">
        <FormField
          label={t('firstName')}
          name="firstName"
          required
          placeholder={t('firstNamePlaceholder')}
          autoComplete="given-name"
        />
        <FormField
          label={t('lastName')}
          name="lastName"
          required
          placeholder={t('lastNamePlaceholder')}
          autoComplete="family-name"
        />
      </div>

      <div className="grid grid-cols-2 gap-[20px] md:gap-[30px]">
        <FormField
          label={t('email')}
          name="email"
          type="email"
          required
          placeholder={t('emailPlaceholder')}
          autoComplete="email"
        />
        <FormField
          label={t('phone')}
          name="phone"
          type="tel"
          required
          placeholder={t('phonePlaceholder')}
          autoComplete="tel"
        />
      </div>

      <SelectField
        label={t('selectHousing')}
        name="housing"
        required
        placeholder={t('selectHousingPlaceholder')}
        options={content.housings.map((h) => ({
          label: h.name,
          value: h.slug,
        }))}
      />

      <div className="grid grid-cols-2 gap-[20px] md:gap-[30px]">
        <FormField
          label={t('dateOfStay')}
          name="dateOfStay"
          type="date"
          required
        />
        <FormField
          label={t('dateOfLeave')}
          name="dateOfLeave"
          type="date"
          required
        />
      </div>

      <FormField
        label={t('addons')}
        name="addons"
        textarea
        placeholder={t('addonsPlaceholder')}
        textareaMinHeight={50}
        textareaRows={2}
      />

      <FormField
        label={t('message')}
        name="message"
        textarea
        required
        placeholder={t('messagePlaceholder')}
        textareaMinHeight={150}
        textareaRows={2}
      />

      <button
        type="submit"
        className="text-ink mt-[20px] block self-start font-serif text-[18px] leading-[19.8px] font-normal md:mt-[20px] md:text-[22px] md:leading-[24.2px] lg:mt-[30px] lg:text-[28px] lg:leading-[32px]"
      >
        <MxpSlideUnderline>{tc('bookNow')}</MxpSlideUnderline>
      </button>
    </form>
  );
};

interface FieldProps {
  label: string;
  name: string;
  type?: string;
  textarea?: boolean;
  required?: boolean;
  placeholder?: string;
  autoComplete?: string;
  textareaMinHeight?: number;
  textareaRows?: number;
}

interface SelectOption {
  value: string;
  label: string;
}
