import { localeAlternates } from "@/lib/seo";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ReserveCTA } from "@/components/ReserveCTA";
import { BlurWords } from "@/components/motion/BlurWords";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedImageReveal } from "@/components/motion/AnimatedImageReveal";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "privatisationPage" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/privatisation") };
}

const GRID_IMAGES = [
  "/photos/privatisation/meeting.jpg",
  "/photos/privatisation/table.jpg",
  "/photos/privatisation/appetizer.jpg",
  "/photos/privatisation/working.jpg",
];

export default async function PrivatisationPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("privatisationPage");
  const services = t.raw("services") as string[];

  return (
    <>
      <Nav />
      <main className="relative w-full bg-cream pt-[120px] pb-[70px] md:pt-[200px] md:pb-[120px] lg:pb-[200px]">
        <div className="flex w-full flex-col gap-[70px] md:gap-[120px] lg:gap-[200px]">
          <section className="relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <header className="mx-auto flex w-full max-w-[1340px] flex-col gap-[14px] md:gap-[30px]">
              <BlurWords
                as="h1"
                text={t("heading")}
                delay={0.2}
                className="font-serif text-[64px] font-normal leading-[57.6px] text-ink md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]"
              />
              <AnimatedFadeUp
                as="p"
                delay={0.3}
                className="max-w-[350px] font-serif text-[24px] font-normal leading-[24px] text-ink md:max-w-[500px] md:text-[32px] md:leading-[32px] lg:max-w-[680px] lg:text-[40px] lg:leading-[40px]"
              >
                {t("tagline")}
              </AnimatedFadeUp>
            </header>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[30px] md:grid-cols-2 md:gap-[50px]">
              <AnimatedFadeUp
                as="p"
                className="max-w-[560px] font-sans text-[16px] font-normal leading-[22.4px] tracking-[-0.04em] text-ink lg:text-[18px] lg:leading-[25.2px]"
              >
                {t("intro")}
              </AnimatedFadeUp>
              <AnimatedImageReveal className="relative aspect-[4/3] w-full overflow-hidden">
                <Image
                  src="/photos/privatisation/sauna.jpg"
                  alt={t("imageAlt")}
                  fill
                  sizes="(min-width: 810px) 50vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
            </div>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-2 gap-[10px] md:grid-cols-4">
              {GRID_IMAGES.map((src, i) => (
                <AnimatedImageReveal
                  key={src}
                  delay={i * 0.08}
                  className="relative aspect-square w-full overflow-hidden"
                >
                  <Image
                    src={src}
                    alt={t("imageAlt")}
                    fill
                    sizes="(min-width: 810px) 25vw, 50vw"
                    className="object-cover"
                  />
                </AnimatedImageReveal>
              ))}
            </div>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 gap-[40px] md:grid-cols-2 md:gap-[50px]">
              <AnimatedFadeUp className="flex flex-col gap-[14px]">
                <h2 className="font-serif text-[32px] font-normal leading-[32px] text-ink lg:text-[40px] lg:leading-[40px]">
                  {t("optionsHeading")}
                </h2>
                <p className="max-w-[480px] font-sans text-[16px] font-normal leading-[22.4px] tracking-[-0.04em] text-ink lg:text-[18px] lg:leading-[25.2px]">
                  {t("options")}
                </p>
              </AnimatedFadeUp>

              <AnimatedFadeUp delay={0.1} className="flex flex-col gap-[14px]">
                <h2 className="font-serif text-[32px] font-normal leading-[32px] text-ink lg:text-[40px] lg:leading-[40px]">
                  {t("servicesHeading")}
                </h2>
                <p className="font-sans text-[16px] font-normal leading-[22.4px] tracking-[-0.04em] text-ink lg:text-[18px] lg:leading-[25.2px]">
                  {t("servicesIntro")}
                </p>
                <ul className="flex flex-col font-sans text-[16px] leading-[22.4px] tracking-[-0.04em] text-ink lg:text-[18px]">
                  {services.map((s) => (
                    <li key={s} className="border-t border-ink/15 py-[10px]">
                      {s}
                    </li>
                  ))}
                </ul>
              </AnimatedFadeUp>
            </div>

            <div className="mx-auto w-full max-w-[1340px]">
              <Link
                href="/contact"
                className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{t("cta")}</MxpSlideUnderline>
              </Link>
            </div>
          </section>

          <ReserveCTA />
        </div>
        <Footer />
      </main>
    </>
  );
}
