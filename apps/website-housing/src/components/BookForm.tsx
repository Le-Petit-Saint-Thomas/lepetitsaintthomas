"use client";

import type { FormEvent } from "react";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { useLocale, useTranslations } from "next-intl";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

export function BookForm() {
  const content = getContent(useLocale() as Locale);
  const t = useTranslations("form");
  const tc = useTranslations("common");

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Static template — no real submit logic.
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t("bookingFormAria")}
      className="flex w-full flex-col gap-[20px] md:gap-[30px]"
    >
      <div className="grid grid-cols-2 gap-[20px] md:gap-[30px]">
        <FormField
          label={t("firstName")}
          name="firstName"
          required
          placeholder={t("firstNamePlaceholder")}
          autoComplete="given-name"
        />
        <FormField
          label={t("lastName")}
          name="lastName"
          required
          placeholder={t("lastNamePlaceholder")}
          autoComplete="family-name"
        />
      </div>

      <div className="grid grid-cols-2 gap-[20px] md:gap-[30px]">
        <FormField
          label={t("email")}
          name="email"
          type="email"
          required
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
        />
        <FormField
          label={t("phone")}
          name="phone"
          type="tel"
          required
          placeholder={t("phonePlaceholder")}
          autoComplete="tel"
        />
      </div>

      <SelectField
        label={t("selectHousing")}
        name="housing"
        required
        placeholder={t("selectHousingPlaceholder")}
        options={content.housings.map((h) => ({ value: h.slug, label: h.name }))}
      />

      <div className="grid grid-cols-2 gap-[20px] md:gap-[30px]">
        <FormField label={t("dateOfStay")} name="dateOfStay" type="date" required />
        <FormField label={t("dateOfLeave")} name="dateOfLeave" type="date" required />
      </div>

      <FormField
        label={t("addons")}
        name="addons"
        textarea
        placeholder={t("addonsPlaceholder")}
        textareaMinHeight={50}
        textareaRows={2}
      />

      <FormField
        label={t("message")}
        name="message"
        textarea
        required
        placeholder={t("messagePlaceholder")}
        textareaMinHeight={150}
        textareaRows={2}
      />

      <button
        type="submit"
        className="mt-[20px] block self-start font-serif text-[18px] font-normal leading-[19.8px] text-ink md:mt-[20px] md:text-[22px] md:leading-[24.2px] lg:mt-[30px] lg:text-[28px] lg:leading-[32px]"
      >
        <MxpSlideUnderline>{tc("bookNow")}</MxpSlideUnderline>
      </button>
    </form>
  );
}

type FieldProps = {
  label: string;
  name: string;
  type?: string;
  textarea?: boolean;
  required?: boolean;
  placeholder?: string;
  autoComplete?: string;
  textareaMinHeight?: number;
  textareaRows?: number;
};

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <span className="font-sans text-[12px] font-normal leading-[16.8px] tracking-[-0.04em] text-ink lg:text-[14px] lg:leading-[19.6px]">
      {label}
      {required ? <span className="text-[#c0392b]">*</span> : null}
    </span>
  );
}

function FormField({
  label,
  name,
  type = "text",
  textarea = false,
  required = false,
  placeholder,
  autoComplete,
  textareaMinHeight,
  textareaRows = 2,
}: FieldProps) {
  const sharedClassName =
    "border-b border-ink/30 bg-transparent px-0 py-4 font-sans text-[16px] font-normal leading-[19.2px] text-ink outline-none transition-colors placeholder:text-ink/40 focus:border-ink";
  return (
    <label className="flex flex-col">
      <FieldLabel label={label} required={required} />
      {textarea ? (
        <textarea
          name={name}
          required={required}
          placeholder={placeholder}
          rows={textareaRows}
          style={textareaMinHeight ? { minHeight: `${textareaMinHeight}px` } : undefined}
          className={`${sharedClassName} pt-4 pb-[15px] resize-none`}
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
}

type SelectOption = { value: string; label: string };

function SelectField({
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
}) {
  return (
    <label className="flex flex-col gap-[10px]">
      <FieldLabel label={label} required={required} />
      <select
        name={name}
        required={required}
        defaultValue=""
        className="h-[51px] border-b border-ink/30 bg-transparent px-0 py-4 font-sans text-[16px] font-normal leading-[19.2px] text-ink outline-none transition-colors focus:border-ink"
      >
        <option value="" disabled>
          {placeholder ?? "…"}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
