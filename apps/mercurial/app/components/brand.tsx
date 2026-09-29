export function BrandMark() {
  return (
    <span className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg font-mono text-sm font-semibold">
      F
    </span>
  );
}

export function BrandWordmark({ className = "truncate font-semibold tracking-tight" }: { className?: string }) {
  return <span className={className}>famille.stock</span>;
}

export function BrandLockup() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark />
      <BrandWordmark />
    </div>
  );
}
