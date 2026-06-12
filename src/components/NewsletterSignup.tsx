"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useCreateNewsletterSubscription } from "@/hooks/newsletterSubscription/newsletterSubscription";

const EMAIL_RE = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;

/**
 * Modern (non-Ant) newsletter form for the App Router footer. Reuses the same
 * `useCreateNewsletterSubscription` mutation as the legacy footer so behaviour
 * and the backend contract are unchanged.
 */
export function NewsletterSignup() {
  const t = useTranslations("newsletter");
  const { createNewsletterSubscription, isMutating } =
    useCreateNewsletterSubscription();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "error" | "invalid">(
    "idle"
  );

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email)) {
      setStatus("invalid");
      return;
    }
    try {
      await createNewsletterSubscription({ email });
      setStatus("ok");
      setEmail("");
    } catch {
      setStatus("error");
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
      {/* Visually hidden but present in the DOM so the field has a real <label>
          (the compact footer has no visible label by design). */}
      <label htmlFor="newsletter-email" className="sr-only">
        {t("ariaLabel")}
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
          if (status !== "idle") setStatus("idle");
        }}
        placeholder={t("placeholder")}
        className="w-full border border-cream/30 bg-transparent px-4 py-2.5 font-barlow text-sm text-cream placeholder:text-cream/50 focus:border-cream focus:outline-none"
      />
      <button
        type="submit"
        disabled={isMutating}
        className="border border-cream bg-cream px-5 py-2.5 font-barlow text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-300 hover:bg-transparent hover:text-cream disabled:opacity-60"
      >
        {isMutating ? "…" : t("submit")}
      </button>
      {status === "ok" && (
        <p className="font-barlow text-xs text-cream/80" role="status">
          {t("success")}
        </p>
      )}
      {status === "invalid" && (
        <p className="font-barlow text-xs text-cream" role="alert">
          {t("invalid")}
        </p>
      )}
      {status === "error" && (
        <p className="font-barlow text-xs text-cream" role="alert">
          {t("error")}
        </p>
      )}
    </form>
  );
}
