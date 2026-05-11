import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Privacy Policy — Bellevoire",
  description: "How Bellevoire collects, uses, and protects your information.",
};

const sections: { title: string; body: (string | string[])[] }[] = [
  {
    title: "1. Information We Collect",
    body: [
      [
        "Personal Information: Name, email address, phone number, postal address, payment details, identification documents (where required for legal compliance).",
        "Booking Details: Dates of stay, preferences, special requests, and services purchased.",
        "Technical Data: IP address, browser type, device information, referring URLs, and pages viewed on our site.",
        "Communications: Records of your communications with us, including emails, inquiries, and feedback.",
      ],
    ],
  },
  {
    title: "2. How We Use Your Information",
    body: [
      "We use your information to:",
      [
        "Process and manage bookings",
        "Provide customer service",
        "Customize and enhance your stay",
        "Send confirmations and marketing communications (where permitted by law)",
        "Comply with legal obligations",
      ],
    ],
  },
  {
    title: "3. Sharing Your Information",
    body: [
      "We do not sell your personal information. We may share your data with trusted service providers (such as payment processors and IT vendors) who assist us in operating our business, and with regulatory or legal authorities where required by law.",
    ],
  },
  {
    title: "4. Cookies",
    body: [
      "Our website uses cookies and similar technologies to improve your browsing experience, analyze site usage, and personalize content. You can manage cookie preferences in your browser settings.",
    ],
  },
  {
    title: "5. Data Security",
    body: [
      "We implement appropriate technical and organizational measures to safeguard your personal information against unauthorized access, alteration, disclosure, or destruction.",
    ],
  },
  {
    title: "6. Your Rights",
    body: [
      "You have the right to access, correct, or delete your personal information, and to object to or restrict certain processing activities. Contact us at info@bellevoire.com to exercise these rights.",
    ],
  },
  {
    title: "7. Retention",
    body: [
      "We retain your personal information only for as long as necessary to fulfill the purposes outlined in this Privacy Policy, comply with legal obligations, resolve disputes, and enforce our agreements.",
    ],
  },
  {
    title: "8. Changes to This Policy",
    body: [
      "We may update this Privacy Policy from time to time. We will post the revised policy on our website with an updated effective date.",
    ],
  },
  {
    title: "9. Contact Us",
    body: [
      "If you have any questions about this Privacy Policy or our data practices, please contact us at info@bellevoire.com or write to 128 Rue de Rivoli, 4th Arrondissement 75001 Paris, France.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <Nav />
      <main className="relative w-full bg-cream pt-[200px]">
        <section className="mx-auto flex w-full max-w-[1100px] flex-col gap-[60px] px-[50px] pb-[140px]">
          <header className="flex flex-col gap-6">
            <h1 className="font-serif text-[120px] font-normal leading-[108px] text-ink">
              Privacy Policy
            </h1>
            <p className="font-sans text-[14px] tracking-[0.06em] text-ink/60">Last update: January 2026</p>
            <p className="max-w-[860px] font-sans text-[20px] font-normal leading-[24px] tracking-[-0.03em] text-ink">
              Bellevoire respects your privacy and is committed to protecting
              your personal data. This policy explains how we collect, use, and
              protect your information when you visit our website, make a
              booking, or interact with us in other ways.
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
