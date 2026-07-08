import { cn } from "@lpst/shared-ui/utils";

/**
 * Terracotta page header band for utility pages (PDF viewers, booking, offer).
 * Top padding clears the fixed nav; the dark band keeps the nav's white text
 * legible at the top of the page.
 */
export function PageHeader({
  title,
  children,
  className,
}: {
  title: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("bg-primary text-white", className)}>
      <div className="mx-auto w-full max-w-screen-2xl px-5 pb-10 pt-28 text-center md:px-10 md:pb-12 md:pt-36">
        <h1 className="font-serif text-[40px] italic leading-[1.05] md:text-[64px]">
          {title}
        </h1>
        {children && (
          <div className="mx-auto mt-5 max-w-2xl font-barlow text-[15px] font-light leading-relaxed text-white/90">
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
