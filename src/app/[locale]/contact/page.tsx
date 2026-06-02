import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ReserveCTA } from "@/components/ReserveCTA";
import { FAQSection } from "@/components/FAQSection";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

export const metadata: Metadata = {
  title: "Contact — Bellevoire",
  description:
    "Whether you're planning your stay or have a special request, our team is here to guide you.",
};

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const content = getContent(locale as Locale);
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1={"Let’s"}
          titleLine2="Connect"
          italicLine={2}
          titleVariant="inline-center"
          taglineWidth={450}
          imageBrightness={0.8}
          tagline="Whether you're planning your stay or have a special request"
          imageSrc="/images/contact-hero.jpg"
          imageAlt="Contact Bellevoire"
        />

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] pb-[70px] md:gap-[120px] md:pt-[120px] md:pb-[120px] lg:gap-[200px] lg:pt-[200px] lg:pb-[200px]">
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] lg:gap-[100px] md:px-[50px]">
            {/* Bundle: centered stacked block (300 phone / 450 tablet / 650 desktop) —
                line1 left, line2 right-aligned (no phone centering). */}
            <div className="mx-auto flex w-full max-w-[300px] flex-col items-center md:max-w-[450px] lg:max-w-[650px]">
              <MotionH2 align="left">Need assistance?</MotionH2>
              <MotionH2 italic align="right" delay={0.2}>We&rsquo;re here to guide</MotionH2>
            </div>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[40px] md:grid-cols-[1fr_1.54fr] md:gap-[60px] lg:grid-cols-[1fr_1fr]">
              <AnimatedFadeUp className="order-2 flex flex-col gap-[30px] md:order-none md:gap-[50px]">
                <div className="flex flex-col gap-[10px]">
                  <h3 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">Contact Us</h3>
                  <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                    Let&rsquo;s talk. Whatever you need, we&rsquo;re ready to help.
                  </p>
                </div>
                <div className="flex flex-col gap-[14px]">
                  <ContactItem label="Email">
                    <a href={content.contact.emailHref} className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.email}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  <ContactItem label="Phone">
                    <a href={content.contact.phoneHref} className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  <ContactItem label="Whatsapp">
                    <a href="https://wa.me/0112345678900" target="_blank" rel="noopener noreferrer" className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                </div>
                <ContactItem label="Address" stack>
                  <h5 className="max-w-[220px] font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">{content.contact.address}</h5>
                </ContactItem>
              </AnimatedFadeUp>

              <AnimatedFadeUp delay={0.15} className="order-1 md:order-none">
                <form className="flex w-full flex-col gap-[10px] md:gap-[30px]" aria-label="Contact form">
                  <div className="grid grid-cols-2 gap-[20px]">
                    <FormField label="First Name" name="firstName" autoComplete="given-name" />
                    <FormField label="Last Name" name="lastName" autoComplete="family-name" />
                  </div>
                  <FormField label="Your email" name="email" type="email" autoComplete="email" />
                  <FormField label="Your phone no" name="phone" type="tel" autoComplete="tel" />
                  <FormField label="Your Message" name="message" textarea />
                  <button
                    type="submit"
                    className="mt-[20px] self-start font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:mt-[20px] md:text-[22px] md:leading-[24.2px] lg:mt-[30px] lg:text-[28px] lg:leading-[30.8px]"
                  >
                    <MxpSlideUnderline>Send Message</MxpSlideUnderline>
                  </button>
                </form>
              </AnimatedFadeUp>
            </div>
          </section>

          <ReserveCTA />

          <FAQSection />
        </div>
      </main>
      <Footer />
    </>
  );
}

function ContactItem({ label, children, stack = false }: { label: string; children: React.ReactNode; stack?: boolean }) {
  if (stack) {
    return (
      <div className="flex flex-col gap-1">
        <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-cream-4 lg:text-[16px] lg:leading-[22.4px]">{label}:</p>
        {children}
      </div>
    );
  }
  return (
    <div className="flex flex-row items-baseline gap-3">
      <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-cream-4 lg:text-[16px] lg:leading-[22.4px]">{label}:</p>
      <div>{children}</div>
    </div>
  );
}

function FormField({ label, name, type = "text", textarea = false, autoComplete }: { label: string; name: string; type?: string; textarea?: boolean; autoComplete?: string }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      {textarea ? (
        <textarea name={name} placeholder={label} rows={5} className="h-[150px] resize-none border-b border-ink/30 bg-transparent py-4 font-sans text-[16px] leading-[19.2px] text-ink outline-none transition-colors focus:border-ink" />
      ) : (
        <input name={name} type={type} placeholder={label} autoComplete={autoComplete} className="border-b border-ink/30 bg-transparent py-4 font-sans text-[16px] leading-[19.2px] text-ink outline-none transition-colors focus:border-ink" />
      )}
    </label>
  );
}
