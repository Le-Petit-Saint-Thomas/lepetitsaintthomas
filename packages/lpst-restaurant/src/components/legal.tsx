import { PageHeader } from '@/components/page-header';

/** Page frame for legal/text routes: terracotta header + a readable prose column. */
export const LegalLayout = ({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <>
    <PageHeader title={title}>{intro}</PageHeader>
    <section className="mx-auto w-full max-w-3xl px-5 py-16 md:px-8 md:py-20">
      <div className="flex flex-col gap-12">{children}</div>
    </section>
  </>
);

/** A titled block of legal prose. */
export const LegalSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="flex flex-col gap-4">
    <h2 className="text-foreground font-serif text-2xl italic md:text-3xl">
      {title}
    </h2>
    <div className="font-barlow text-foreground/80 [&_a]:text-primary [&_strong]:text-foreground flex flex-col gap-4 text-[15px] leading-relaxed font-light [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-medium [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
      {children}
    </div>
  </section>
);
