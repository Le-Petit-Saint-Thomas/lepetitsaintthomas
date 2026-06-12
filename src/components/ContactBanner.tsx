import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";

/**
 * Full-bleed image band with an optional heading and a CTA — the editorial
 * version of the legacy pages' "-footer" background sections.
 */
export function ContactBanner({
  image,
  alt,
  heading,
  cta,
}: {
  image: string;
  alt: string;
  heading?: string;
  cta: { label: string; href: string };
}) {
  const ctaCls =
    "inline-flex items-center justify-center border border-white px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-white hover:text-foreground";
  const isInternal = cta.href.startsWith("/");
  const isHttp = cta.href.startsWith("http");
  return (
    <section className="relative flex min-h-svh min-h-dvh w-full items-center justify-center overflow-hidden">
      <Image
        src={image}
        alt={alt}
        fill
        sizes="100vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-black/45" />
      <AnimatedFadeUp className="relative z-10 flex flex-col items-center gap-6 px-6 text-center">
        {heading && (
          <h2 className="max-w-3xl font-serif text-3xl italic text-white md:text-5xl">
            {heading}
          </h2>
        )}
        {isInternal ? (
          <Link href={cta.href} className={ctaCls}>
            {cta.label}
          </Link>
        ) : (
          <a
            href={cta.href}
            {...(isHttp
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className={ctaCls}
          >
            {cta.label}
          </a>
        )}
      </AnimatedFadeUp>
    </section>
  );
}
