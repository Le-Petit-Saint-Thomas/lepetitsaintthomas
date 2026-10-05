import { cn } from '@lpst/shared-ui/utils';

/**
 * Terracotta page header band for utility pages (PDF viewers, booking, offer).
 * Top padding clears the fixed nav; the dark band keeps the nav's white text
 * legible at the top of the page.
 */
export const PageHeader = ({
  title,
  children,
  className,
}: {
  title: string;
  children?: React.ReactNode;
  className?: string;
}) => (
  <section className={cn('bg-primary text-white', className)}>
    <div className="mx-auto w-full max-w-screen-2xl px-5 pt-28 pb-10 text-center md:px-10 md:pt-36 md:pb-12">
      <h1 className="font-serif text-[40px] leading-[1.05] italic md:text-[64px]">
        {title}
      </h1>
      {children && (
        <div className="font-barlow mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed font-light text-white/90">
          {children}
        </div>
      )}
    </div>
  </section>
);
