import { cn } from '../lib/utils';

/** Brand CSS spinner (terracotta). */
export const Spinner = ({
  className,
  label = 'Chargement',
}: {
  className?: string;
  label?: string;
}) => (
  <output
    aria-label={label}
    className={cn(
      'border-primary/25 border-t-primary size-8 animate-spin rounded-full border-2',
      className
    )}
  />
);
