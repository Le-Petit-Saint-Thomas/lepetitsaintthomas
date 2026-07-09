/** Shared admin sub-page frame: title + optional description + action slot.
 *  Section-to-section navigation lives in the sidebar (no back-link here). */
export function AdminPage({
  title,
  description,
  action,
  maxWidth = 'max-w-5xl',
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`mx-auto w-full ${maxWidth} px-5 py-10 md:px-8`}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="font-serif text-3xl italic text-foreground md:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 font-barlow text-sm font-light text-foreground/60">
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      <div className="mt-8">{children}</div>
    </div>
  );
}
