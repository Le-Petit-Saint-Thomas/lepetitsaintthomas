"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Status = "idle" | "submitting" | "success" | "error";

export function ContactForm() {
  const tf = useTranslations("form");
  const tc = useTranslations("common");

  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      firstName: String(data.get("firstName") ?? "").trim(),
      lastName: String(data.get("lastName") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      message: String(data.get("message") ?? "").trim(),
    };

    if (!payload.firstName || !payload.lastName || !payload.email || !payload.message) {
      setStatus("error");
      setErrorMessage(tf("requiredError"));
      return;
    }

    setStatus("submitting");
    setErrorMessage("");

    try {
      const response = await fetch(`${API_URL}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error(`Request failed: ${response.status}`);

      setStatus("success");
      form.reset();
    } catch {
      setStatus("error");
      setErrorMessage(tf("errorBody"));
    }
  }

  if (status === "success") {
    return (
      <div className="flex flex-col gap-[14px]" role="status" aria-live="polite">
        <h3 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
          {tf("successTitle")}
        </h3>
        <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
          {tf("successBody")}
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full flex-col gap-[10px] md:gap-[30px]"
      aria-label={tf("contactFormAria")}
      noValidate
    >
      <div className="grid grid-cols-2 gap-[20px]">
        <FormField label={tf("firstName")} name="firstName" autoComplete="given-name" required />
        <FormField label={tf("lastName")} name="lastName" autoComplete="family-name" required />
      </div>
      <FormField label={tf("email")} name="email" type="email" autoComplete="email" required />
      <FormField label={tf("phone")} name="phone" type="tel" autoComplete="tel" />
      <FormField label={tf("message")} name="message" textarea required />

      {status === "error" && errorMessage ? (
        <p
          role="alert"
          aria-live="assertive"
          className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-[#9b2c2c] lg:text-[16px] lg:leading-[22.4px]"
        >
          {errorMessage}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "submitting"}
        className="mt-[20px] self-start font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink transition-opacity disabled:opacity-50 md:mt-[20px] md:text-[22px] md:leading-[24.2px] lg:mt-[30px] lg:text-[28px] lg:leading-[30.8px]"
      >
        <MxpSlideUnderline>
          {status === "submitting" ? tf("sending") : tc("sendMessage")}
        </MxpSlideUnderline>
      </button>
    </form>
  );
}

function FormField({
  label,
  name,
  type = "text",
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
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      {textarea ? (
        <textarea
          name={name}
          placeholder={label}
          rows={5}
          required={required}
          className="h-[150px] resize-none border-b border-ink/30 bg-transparent py-4 font-sans text-[16px] leading-[19.2px] text-ink outline-none transition-colors focus:border-ink"
        />
      ) : (
        <input
          name={name}
          type={type}
          placeholder={label}
          autoComplete={autoComplete}
          required={required}
          className="border-b border-ink/30 bg-transparent py-4 font-sans text-[16px] leading-[19.2px] text-ink outline-none transition-colors focus:border-ink"
        />
      )}
    </label>
  );
}
