import * as React from "react";
import { cn } from "@/lib/utils";

function Label({
  className,
  required,
  ...props
}: React.ComponentProps<"label"> & { required?: boolean }) {
  return (
    <label
      data-slot="label"
      className={cn(
        "font-barlow text-xs font-semibold uppercase tracking-[0.12em] text-foreground/70",
        className
      )}
      {...props}
    >
      {props.children}
      {required && <span className="ml-0.5 text-primary">*</span>}
    </label>
  );
}

export { Label };
