import * as React from 'react';

import { cn } from '../lib/utils';

const Textarea = ({
  className,
  ...props
}: React.ComponentProps<'textarea'>) => (
  <textarea
    data-slot="textarea"
    className={cn(
      'border-input bg-background font-barlow text-foreground flex min-h-24 w-full border px-3.5 py-2.5 text-sm transition-colors outline-none',
      'placeholder:text-muted-foreground',
      'focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-2',
      'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
      'disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
);

export { Textarea };
