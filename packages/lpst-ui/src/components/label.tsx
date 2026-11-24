import * as React from 'react';

import { cn } from '../lib/utils';

const Label = ({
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
    {props.children}
    {required && <span className="text-primary ml-0.5">*</span>}
  </label>
);

export { Label };
