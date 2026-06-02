import { localeAlternates } from "@/lib/seo";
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
import { getTranslations } from "next-intl/server";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contactPage" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/contact") };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const content = getContent(locale as Locale);
  const t = await getTranslations("contactPage");
  const tc = await getTranslations("common");
  const tf = await getTranslations("form");
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1={"Le"}
          titleLine2={t("line2")}
          italicLine={2}
          titleVariant="inline-center"
          taglineWidth={450}
          imageBrightness={0.8}
          tagline={t("tagline")}
          imageSrc="/photos/contact/gallery-1.jpg"
          imageAlt="Le Clos du Petit Saint Thomas"
        />

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] pb-[70px] md:gap-[120px] md:pt-[120px] md:pb-[120px] lg:gap-[200px] lg:pt-[200px] lg:pb-[200px]">
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] lg:gap-[100px] md:px-[50px]">
            {/* Bundle: centered stacked block (300 phone / 450 tablet / 650 desktop) —
                line1 left, line2 right-aligned (no phone centering). */}
            <div className="mx-auto flex w-full max-w-[300px] flex-col items-center md:max-w-[450px] lg:max-w-[650px]">
              <MotionH2 align="left">{t("eyebrow1")}</MotionH2>
              <MotionH2 italic align="right" delay={0.2}>{t("eyebrow2")}</MotionH2>
            </div>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[40px] md:grid-cols-[1fr_1.54fr] md:gap-[60px] lg:grid-cols-[1fr_1fr]">
              <AnimatedFadeUp className="order-2 flex flex-col gap-[30px] md:order-none md:gap-[50px]">
                <div className="flex flex-col gap-[10px]">
                  <h3 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">{t("heading")}</h3>
                  <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                    {t("blurb")}
                  </p>
                </div>
                <div className="flex flex-col gap-[14px]">
                  <ContactItem label={t("emailLabel")}>
                    <a href={content.contact.emailHref} className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.email}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  <ContactItem label={t("phoneLabel")}>
                    <a href={content.contact.phoneHref} className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  {/* TODO(content): no real WhatsApp number yet — hidden until one is provided.
                  <ContactItem label={t("whatsappLabel")}>
                    <a href="https://wa.me/0112345678900" target="_blank" rel="noopener noreferrer" className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  */}
                </div>
                <ContactItem label={t("addressLabel")} stack>
                  <h5 className="max-w-[220px] font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">{content.contact.address}</h5>
                </ContactItem>
                {/* Google Maps embed below the address. data-lenis-prevent + inline
                    pointer-events re-enable interaction (globals.css disables iframe
                    pointer-events during smooth scroll). */}
                <div data-lenis-prevent className="w-full overflow-hidden border border-ink/15">
                  <iframe
                    title={t("mapTitle")}
                    src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d129398.49721758532!2d-1.9376673707800434!3d46.94388794122046!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x4805afaa9a806a89%3A0x290566c26fa80eb6!2sLe%20Clos%20du%20Petit%20Saint%20Thomas!5e0!3m2!1sfr!2sfr!4v1780414366511!5m2!1sfr!2sfr"
                    className="block h-[280px] w-full md:h-[320px]"
                    style={{ border: 0, pointerEvents: "auto" }}
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </AnimatedFadeUp>

              <AnimatedFadeUp delay={0.15} className="order-1 md:order-none">
                <form className="flex w-full flex-col gap-[10px] md:gap-[30px]" aria-label={tf("contactFormAria")}>
                  <div className="grid grid-cols-2 gap-[20px]">
                    <FormField label={tf("firstName")} name="firstName" autoComplete="given-name" />
                    <FormField label={tf("lastName")} name="lastName" autoComplete="family-name" />
                  </div>
                  <FormField label={tf("email")} name="email" type="email" autoComplete="email" />
                  <FormField label={tf("phone")} name="phone" type="tel" autoComplete="tel" />
                  <FormField label={tf("message")} name="message" textarea />
                  <button
                    type="submit"
                    className="mt-[20px] self-start font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:mt-[20px] md:text-[22px] md:leading-[24.2px] lg:mt-[30px] lg:text-[28px] lg:leading-[30.8px]"
                  >
                    <MxpSlideUnderline>{tc("sendMessage")}</MxpSlideUnderline>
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
