import * as React from 'react';

import { cn } from '../lib/utils';

const Label = ({
  children,
  className,
  required,
  ...props
}: React.ComponentProps<'label'> & { required?: boolean }) => (
  <label
    data-slot="label"
    className={cn(
      'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase',
      className
    )}
    {...props}
  >
    {children}
    {required && (
      <span aria-hidden="true" className="text-primary ml-0.5">
        *
      </span>
    )}
  </label>
);

export { Label };
