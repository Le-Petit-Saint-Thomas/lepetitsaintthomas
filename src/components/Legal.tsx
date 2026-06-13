import { PageHeader } from "@/components/PageHeader";

/** Page frame for legal/text routes: terracotta header + a readable prose column. */
export function LegalLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageHeader title={title}>{intro}</PageHeader>
      <section className="mx-auto w-full max-w-3xl px-5 py-16 md:px-8 md:py-20">
        <div className="flex flex-col gap-12">{children}</div>
      </section>
    </>
  );
}

/** A titled block of legal prose. */
export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-serif text-2xl italic text-foreground md:text-3xl">
        {title}
      </h2>
      <div className="flex flex-col gap-4 font-barlow text-[15px] font-light leading-relaxed text-foreground/80 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
