import { cn } from '@lpst/shared-ui/utils';

type SectionProps = React.HTMLAttributes<HTMLElement> & {
  as?: 'section' | 'div';
  /** Cream background tint for alternating rhythm. */
  tinted?: boolean;
};

/** Standard horizontal rhythm + max width for content sections. */
export const Section = ({
  as: Tag = 'section',
  tinted,
  className,
  children,
  ...rest
}: SectionProps) => (
  <Tag className={cn(tinted && 'bg-cream', className)} {...rest}>
    <div className="mx-auto w-full max-w-screen-2xl px-5 py-16 md:px-10 md:py-24">
      {children}
    </div>
  </Tag>
);

/** Small uppercase Barlow eyebrow above a section heading. */
export const Eyebrow = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => <p className={cn('text-label text-primary', className)}>{children}</p>;
