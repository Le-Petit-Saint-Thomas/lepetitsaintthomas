import { cn } from 'lpst-ui/lib/utils';

import { Link } from '@/i18n/navigation';

/**
 * Standard inline link styling used across the site.
 * 16px Inter, uppercase, slight negative tracking, thin underline at 6px offset,
 * smooth opacity fade on hover.
 */
export const LinkWithArrow = ({
  href,
  children,
  className,
  external,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  external?: boolean;
}) => {
  const cls = cn(
    'inline-block font-sans text-[16px] font-semibold tracking-[-0.01em] uppercase underline decoration-1 underline-offset-[3px] transition-opacity duration-300 hover:opacity-70',
    className
  );

  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
};
