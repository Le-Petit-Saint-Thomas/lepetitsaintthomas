import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy — Bellevoire",
  description: "How Bellevoire collects, uses, and protects your information.",
};

const intro =
  "Bellevoire (“we,” “us,” or “our”) respects your privacy and is committed to protecting your personal data. This Privacy Policy explains how we collect, use, and protect your information when you visit our website, make a booking, or interact with us in other ways.";

const sections: LegalSection[] = [
  {
    title: "1. Information We Collect",
    blocks: [
      { kind: "p", text: "We may collect:" },
      {
        kind: "ul",
        items: [
          "Personal Information: Name, email address, phone number, postal address, payment details, identification documents (where required for legal compliance).",
          "Booking Details: Dates of stay, preferences, special requests, and services purchased.",
          "Technical Data: IP address, browser type, device information, referring URLs, and pages viewed on our site.",
          "Communications: Records of your communications with us, including emails, inquiries, and feedback.",
        ],
      },
    ],
  },
  {
    title: "2. How We Use Your Information",
    blocks: [
      { kind: "p", text: "We use your information to:" },
      {
        kind: "ul",
        items: [
          "Process and manage bookings",
          "Provide customer service",
          "Customize and enhance your stay",
          "Send confirmations and marketing communications (where permitted by law)",
          "Comply with legal obligations",
        ],
      },
    ],
  },
  {
    title: "3. Sharing Your Information",
    blocks: [
      { kind: "p", text: "We may share your information:" },
      {
        kind: "ul",
        items: [
          "With trusted service providers who help us operate our business (e.g., payment processors, IT providers).",
          "To comply with legal requirements.",
          "With your consent, where required.",
        ],
      },
      { kind: "p", text: "We never sell your personal data to third parties." },
    ],
  },
  {
    title: "4. Cookies",
    blocks: [
      { kind: "p", text: "We use cookies and similar technologies to:" },
      {
        kind: "ul",
        items: [
          "Enable website functionality",
          "Analyze site traffic",
          "Personalize your experience",
        ],
      },
      { kind: "p", text: "You can adjust your browser settings to refuse cookies, though this may affect website functionality." },
    ],
  },
  {
    title: "5. Data Security",
    blocks: [
      { kind: "p", text: "We implement appropriate technical and organizational measures to protect your data from unauthorized access, loss, or misuse." },
    ],
  },
  {
    title: "6. Your Rights",
    blocks: [
      { kind: "p", text: "Depending on your jurisdiction, you may have rights to:" },
      {
        kind: "ul",
        items: [
          "Access your personal data",
          "Correct inaccuracies",
          "Request erasure",
          "Object to certain uses",
          "Withdraw consent where processing is based on consent",
        ],
      },
      { kind: "p", text: "To exercise your rights, please contact us at [your email/contact form link]." },
    ],
  },
  {
    title: "7. Retention",
    blocks: [
      { kind: "p", text: "We retain your information only as long as necessary for the purposes described in this Policy, or as required by law." },
    ],
  },
  {
    title: "8. Changes to This Policy",
    blocks: [
      { kind: "p", text: "We may update this Privacy Policy occasionally. Changes will be posted on our website with the revised date." },
    ],
  },
  {
    title: "9. Contact Us",
    blocks: [{ kind: "p", text: "For questions about this Policy, please contact." }],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <Nav />
      <LegalPage title="Privacy Policy" lastUpdate="June 30, 2025" intro={intro} sections={sections} />
      <Footer />
    </>
  );
}
