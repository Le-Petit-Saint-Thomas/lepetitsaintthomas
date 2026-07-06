import { cn } from "@/lib/utils";

/** Brand CSS spinner (terracotta). */
export function Spinner({
  className,
  label = "Chargement",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        "size-8 animate-spin rounded-full border-2 border-primary/25 border-t-primary",
        className
      )}
    />
  );
}
