import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Terms & Conditions — Bellevoire",
  description: "Terms & Conditions governing your use of Bellevoire's website and services.",
};

const sections: { title: string; body: (string | string[])[] }[] = [
  {
    title: "1. Booking & Payment",
    body: [
      [
        "All bookings are subject to availability.",
        "Rates may change without prior notice.",
        "A valid credit card may be required to secure reservations.",
        "Cancellations or modifications may be subject to fees as stated in your booking confirmation.",
      ],
    ],
  },
  {
    title: "2. Check-in & Check-out",
    body: [
      [
        "Check-in: from 3:00 PM",
        "Check-out: by 11:00 AM",
        "Early check-in or late check-out is subject to availability and may incur additional charges.",
      ],
    ],
  },
  {
    title: "3. Guest Conduct",
    body: [
      [
        "Guests must respect hotel property and other guests' comfort.",
        "Smoking is prohibited in all indoor areas.",
        "Pets are allowed only in designated rooms or areas and must be declared at booking.",
      ],
    ],
  },
  {
    title: "4. Liability",
    body: [
      "Bellevoire is not liable for the loss, theft, or damage of personal belongings, except where caused by our negligence. We recommend using in-room safes for valuables and securing personal effects at all times.",
    ],
  },
  {
    title: "5. Intellectual Property",
    body: [
      "All content, branding, photography, and materials on this website are the property of Bellevoire and may not be reproduced, distributed, or used without our prior written consent.",
    ],
  },
  {
    title: "6. Links to Other Websites",
    body: [
      "Our website may contain links to third-party websites for your convenience. Bellevoire is not responsible for the content, privacy practices, or terms of any external site.",
    ],
  },
  {
    title: "7. Changes to Terms",
    body: [
      "We reserve the right to update or modify these Terms at any time. Changes will be posted on this page with an updated effective date. Continued use of our website constitutes acceptance of the revised Terms.",
    ],
  },
  {
    title: "8. Governing Law",
    body: [
      "These Terms are governed by and construed in accordance with the laws of France. Any disputes shall be resolved in the courts of Paris.",
    ],
  },
  {
    title: "9. Contact Us",
    body: [
      "If you have any questions about these Terms, please contact us at info@bellevoire.com or write to 128 Rue de Rivoli, 4th Arrondissement 75001 Paris, France.",
    ],
  },
];

export default function TermsPage() {
  return (
    <>
      <Nav />
      <main className="relative w-full bg-cream pt-[200px]">
        <section className="mx-auto flex w-full max-w-[1100px] flex-col gap-[60px] px-[50px] pb-[140px]">
          <header className="flex flex-col gap-6">
            <h1 className="font-serif text-[120px] font-normal leading-[108px] text-ink">
              Terms &amp; Conditions
            </h1>
            <p className="font-sans text-[14px] tracking-[0.06em] text-ink/60">Last update: January 2026</p>
            <p className="max-w-[860px] font-sans text-[20px] font-normal leading-[24px] tracking-[-0.03em] text-ink">
              These Terms &amp; Conditions govern your use of the Bellevoire
              website and services. By accessing our website or making a
              booking, you agree to these Terms.
            </p>
          </header>

          <div className="flex flex-col gap-[60px]">
            {sections.map((s) => (
              <article key={s.title} className="flex flex-col gap-6">
                <h3 className="font-serif text-[60px] font-normal leading-[60px] tracking-[-0.04em] text-ink">
                  {s.title}
                </h3>
                {s.body.map((item, i) => {
                  if (Array.isArray(item)) {
                    return (
                      <ul
                        key={i}
                        className="flex flex-col gap-3 font-sans text-[20px] font-normal leading-[24px] tracking-[-0.03em] text-ink"
                      >
                        {item.map((bullet) => (
                          <li key={bullet} className="flex items-start gap-3">
                            <span aria-hidden className="mt-[10px] h-px w-4 shrink-0 bg-ink/40" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  return (
                    <p key={i} className="max-w-[860px] font-sans text-[20px] font-normal leading-[24px] tracking-[-0.03em] text-ink">
                      {item}
                    </p>
                  );
                })}
              </article>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
