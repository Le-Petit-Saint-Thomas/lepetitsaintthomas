import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { FAQSection } from "@/components/FAQSection";
import { BookForm } from "@/components/BookForm";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { BlurWords } from "@/components/motion/BlurWords";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

export const metadata: Metadata = {
  title: "Book — Bellevoire",
  description:
    "Select your dates, customize your experience, and let us take care of the rest.",
};

export default function BookPage() {
  return (
    <>
      <Nav />
      <main className="relative w-full bg-cream pt-[120px] pb-[70px] md:pt-[200px] md:pb-[120px] lg:pb-[200px]">
        <div className="flex w-full flex-col gap-[70px] md:gap-[120px] lg:gap-[200px]">
        {/* Heading + form section */}
        <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] lg:gap-[100px] md:px-[50px]">
          <header className="relative mx-auto flex w-full max-w-[1340px] flex-col gap-[14px] md:gap-[30px] lg:gap-[30px]">
            <BlurWords
              as="h1"
              text="Book Your Stay"
              italicFrom={2}
              delay={0.2}
              className="font-serif text-[64px] leading-[57.6px] font-normal text-ink md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]"
            />

            <AnimatedFadeUp
              as="p"
              delay={0.3}
              className="max-w-[350px] font-serif text-[24px] font-normal leading-[24px] text-ink md:max-w-[500px] md:text-[32px] md:leading-[32px] lg:max-w-[650px] lg:text-[40px] lg:leading-[40px]"
            >
              Select your dates, customize your experience, and let us take care of the rest.
            </AnimatedFadeUp>
          </header>

          <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-y-[40px] md:flex-row md:items-start md:gap-x-[50px] md:gap-y-[60px] lg:gap-x-0">
            <AnimatedFadeUp as="aside" delay={0.05} className="flex w-full flex-col gap-[50px] md:flex-1 lg:w-[670px] lg:flex-none lg:shrink-0 lg:pr-[50px]">
              <SidebarCard
                heading="Add-On Services"
                body="Looking for something extra? Browse our curated services to personalize every detail of your stay."
                ctaLabel="View all services"
                ctaHref="/services"
              />
              <SidebarCard
                heading="Add-On Activities"
                body="Explore unique activities designed to elevate your experience."
                ctaLabel="View all activities"
                ctaHref="/activities"
              />
            </AnimatedFadeUp>

            <AnimatedFadeUp delay={0.18} className="w-full md:flex-[1.5_1_0%] lg:w-[670px] lg:flex-none lg:shrink-0">
              <BookForm />
            </AnimatedFadeUp>
          </div>
        </section>

          <FAQSection />
        </div>
      </main>
      <Footer />
    </>
  );
}

function SidebarCard({
  heading,
  body,
  ctaLabel,
  ctaHref,
}: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
}) {
  return (
    <div className="flex flex-col gap-[14px] md:gap-[20px]">
      <div className="flex flex-col gap-[10px]">
        <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
          {heading}
        </h4>
        <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-cream-4 lg:max-w-[420px] lg:text-[16px] lg:leading-[22.4px]">
          {body}
        </p>
      </div>
      <Link
        href={ctaHref}
        className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[13px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
      >
        <MxpSlideUnderline>{ctaLabel}</MxpSlideUnderline>
      </Link>
    </div>
  );
}
