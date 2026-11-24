import * as React from 'react';

import { cn } from '../lib/utils';

const Input = ({
  className,
  type,
  ...props
}: React.ComponentProps<'input'>) => (
  <input
    type={type}
    data-slot="input"
    className={cn(
      'border-input bg-background font-barlow text-foreground flex h-11 w-full border px-3.5 py-2 text-sm transition-colors outline-none',
      'placeholder:text-muted-foreground',
      'focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-2',
      'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
      'disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
);

export { Input };
