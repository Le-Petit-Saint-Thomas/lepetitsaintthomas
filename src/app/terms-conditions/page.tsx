import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LegalPage } from "@/components/LegalPage";
import type { LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms & Conditions — Bellevoire",
  description: "The terms governing your use of the Bellevoire website and services.",
};

const intro =
  "These Terms & Conditions (“Terms”) govern your use of the Bellevoire website and services. By accessing our website or making a booking, you agree to these Terms.";

const sections: LegalSection[] = [
  {
    title: "1. Booking & Payment",
    blocks: [
      {
        kind: "ul",
        items: [
          "All bookings are subject to availability.",
          "Rates may change without prior notice.",
          "A valid credit card may be required to secure reservations.",
          "Cancellations or modifications may be subject to fees as stated in your booking confirmation.",
        ],
      },
    ],
  },
  {
    title: "2. Check-in & Check-out",
    blocks: [
      {
        kind: "ul",
        items: [
          "Check-in: from [Insert Time]",
          "Check-out: by [Insert Time]",
          "Early check-in or late check-out is subject to availability and may incur additional charges.",
        ],
      },
    ],
  },
  {
    title: "3. Guest Conduct",
    blocks: [
      {
        kind: "ul",
        items: [
          "Guests must respect hotel property and other guests’ comfort.",
          "Smoking is prohibited in all indoor areas.",
          "Pets are allowed only in designated rooms or areas and must be declared at booking.",
        ],
      },
    ],
  },
  {
    title: "4. Liability",
    blocks: [
      {
        kind: "ul",
        items: [
          "Bellevoire is not liable for personal injuries, theft, or loss of personal belongings unless caused by negligence on our part.",
          "Guests are responsible for any damage caused to hotel property during their stay.",
        ],
      },
    ],
  },
  {
    title: "5. Intellectual Property",
    blocks: [
      { kind: "p", text: "All content on the Bellevoire website (text, images, logos, designs) is protected by copyright and intellectual property laws. You may not copy, distribute, or modify content without our prior written consent." },
    ],
  },
  {
    title: "6. Links to Other Websites",
    blocks: [
      { kind: "p", text: "Our website may contain links to third-party sites. We are not responsible for their content or privacy practices." },
    ],
  },
  {
    title: "7. Changes to Terms",
    blocks: [
      { kind: "p", text: "Bellevoire reserves the right to modify these Terms at any time. Updates will be posted on our website." },
    ],
  },
  {
    title: "8. Governing Law",
    blocks: [
      { kind: "p", text: "These Terms are governed by the laws of [Your Country/State]. Any disputes shall be resolved in the courts of [Your City/Country]." },
    ],
  },
  {
    title: "9. Contact Us",
    blocks: [{ kind: "p", text: "For questions about these Terms, please contact:" }],
  },
];

export default function TermsPage() {
  return (
    <>
      <Nav />
      <LegalPage title="Terms & Conditions" lastUpdate="June 30, 2025" intro={intro} sections={sections} />
      <Footer />
    </>
  );
}
