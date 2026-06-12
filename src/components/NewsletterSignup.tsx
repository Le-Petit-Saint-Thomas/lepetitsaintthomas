"use client";

import { useState, type FormEvent } from "react";
import { useCreateNewsletterSubscription } from "@/hooks/newsletterSubscription/newsletterSubscription";

const EMAIL_RE = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;

/**
 * Modern (non-Ant) newsletter form for the App Router footer. Reuses the same
 * `useCreateNewsletterSubscription` mutation as the legacy footer so behaviour
 * and the backend contract are unchanged.
 */
export function NewsletterSignup() {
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
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
      <div className="flex">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status !== "idle") setStatus("idle");
          }}
          placeholder="Entrez votre email"
          aria-label="Adresse email"
          className="w-full border border-white/30 bg-transparent px-4 py-2.5 font-barlow text-sm text-white placeholder:text-white/60 focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          disabled={isMutating}
          className="shrink-0 border border-primary bg-primary px-5 py-2.5 font-barlow text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary disabled:opacity-60"
        >
          {isMutating ? "…" : "S'abonner"}
        </button>
      </div>
      {status === "ok" && (
        <p className="font-barlow text-xs text-white/80" role="status">
          Votre inscription à notre newsletter a bien été prise en compte.
        </p>
      )}
      {status === "invalid" && (
        <p className="font-barlow text-xs text-primary" role="alert">
          Adresse mail non valide.
        </p>
      )}
      {status === "error" && (
        <p className="font-barlow text-xs text-primary" role="alert">
          Une erreur est survenue. Merci de réessayer ultérieurement.
        </p>
      )}
    </form>
  );
}
