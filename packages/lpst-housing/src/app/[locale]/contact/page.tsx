import { getTranslations, setRequestLocale } from 'next-intl/server';

import { ContactForm } from '@/components/contact-form';
import { FAQSection } from '@/components/faq-section';
import { Footer } from '@/components/footer';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { Nav } from '@/components/nav';
import { ReserveCTA } from '@/components/reserve-cta';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { pageMetadata } from '@/lib/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contactPage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/contact',
    title: t('metaTitle'),
  });
};

const ContactItem = ({
  label,
  children,
  stack = false,
}: {
  label: string;
  children: React.ReactNode;
  stack?: boolean;
}) => {
  if (stack) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-cream-4 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
          {label}:
        </p>
        {children}
      </div>
    );
  }

  return (
    <div className="flex flex-row items-baseline gap-3">
      <p className="text-cream-4 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
        {label}:
      </p>
      <div>{children}</div>
    </div>
  );
};

const ContactPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const content = getContent(locale);
  const t = await getTranslations('contactPage');

  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1={t('line1')}
          titleLine2={t('line2')}
          italicLine={2}
          titleVariant="inline-center"
          taglineWidth={450}
          imageBrightness={0.8}
          tagline={t('tagline')}
          imageSrc="/photos/gallery/optimized/contact-hero-2.webp"
          imageObjectPosition="center 72%"
          imageAlt="Le Clos du Petit Saint Thomas"
        />

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] pb-[70px] md:gap-[120px] md:pt-[120px] md:pb-[120px] lg:gap-[200px] lg:pt-[200px] lg:pb-[200px]">
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            {/* Bundle: centered stacked block (300 phone / 450 tablet / 650 desktop) —
                line1 left, line2 right-aligned (no phone centering). */}
            <div className="mx-auto flex w-full max-w-[300px] flex-col items-center md:max-w-[450px] lg:max-w-[650px]">
              <MotionH2 align="left">{t('eyebrow1')}</MotionH2>
              <MotionH2 italic align="right" delay={0.2}>
                {t('eyebrow2')}
              </MotionH2>
            </div>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[40px] md:grid-cols-[1fr_1.54fr] md:gap-[60px] lg:grid-cols-[1fr_1fr]">
              <AnimatedFadeUp className="order-2 flex flex-col gap-[30px] md:order-none md:gap-[50px]">
                <div className="flex flex-col gap-[10px]">
                  <h3 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                    {t('heading')}
                  </h3>
                  <p className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                    {t('blurb')}
                  </p>
                </div>
                <div className="flex flex-col gap-[14px]">
                  <ContactItem label={t('emailLabel')}>
                    <a
                      href={content.contact.emailHref}
                      className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
                    >
                      <MxpSlideUnderline>
                        {content.contact.email}
                      </MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  <ContactItem label={t('phoneLabel')}>
                    <a
                      href={content.contact.phoneHref}
                      className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
                    >
                      <MxpSlideUnderline>
                        {content.contact.phone}
                      </MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  {/* Content pending verification: no real WhatsApp number yet — hidden until one is provided.
                  <ContactItem label={t("whatsappLabel")}>
                    <a href="https://wa.me/0112345678900" target="_blank" rel="noopener noreferrer" className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                      <MxpSlideUnderline>{content.contact.phone}</MxpSlideUnderline>
                    </a>
                  </ContactItem>
                  */}
                </div>
                <ContactItem label={t('addressLabel')} stack>
                  <h5 className="text-ink max-w-[220px] font-serif text-[18px] leading-[19.8px] font-normal tracking-[-0.01em] md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">
                    {content.contact.address}
                  </h5>
                </ContactItem>
                {/* Google Maps embed below the address. data-lenis-prevent + inline
                    pointer-events re-enable interaction (globals.css disables iframe
                    pointer-events during smooth scroll). The fixed google.com
                    cross-origin embed needs scripts and its own origin for vendor
                    interaction; it cannot access this site's document. */}
                <div
                  data-lenis-prevent
                  className="border-ink/15 w-full overflow-hidden border"
                >
                  <iframe
                    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                    title={t('mapTitle')}
                    src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d129398.49721758532!2d-1.9376673707800434!3d46.94388794122046!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x4805afaa9a806a89%3A0x290566c26fa80eb6!2sLe%20Clos%20du%20Petit%20Saint%20Thomas!5e0!3m2!1sfr!2sfr!4v1780414366511!5m2!1sfr!2sfr"
                    className="block h-[280px] w-full md:h-[320px]"
                    style={{ border: 0, pointerEvents: 'auto' }}
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </AnimatedFadeUp>

              <AnimatedFadeUp delay={0.15} className="order-1 md:order-none">
                <ContactForm />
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
};

export default ContactPage;
