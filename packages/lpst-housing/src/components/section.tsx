import { cn } from 'lpst-ui/lib/utils';

type SectionProps = React.HTMLAttributes<HTMLElement> & {
  as?: 'section' | 'div';
};

export const Section = ({
  as: Tag = 'section',
  className,
  children,
  ...rest
}: SectionProps) => (
  <Tag
    className={cn('relative w-full px-6 md:px-10 lg:px-[50px]', className)}
    {...rest}
  >
    {children}
  </Tag>
);

export const SectionHeading = ({
  lines,
  className,
}: {
  lines: string[];
  className?: string;
}) => (
  <h2
    className={cn(
      'text-ink font-serif text-[clamp(34px,5.4vw,80px)] leading-[0.9]',
      className
    )}
  >
    {lines.map((line, i) => (
      <span key={i} className="block">
        {line}
      </span>
    ))}
  </h2>
);
