/** Shared admin sub-page frame: title + optional description + action slot.
 *  Section-to-section navigation lives in the sidebar (no back-link here). */
export const AdminPage = ({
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
}) => (
  <div className={`mx-auto w-full ${maxWidth} px-5 py-10 md:px-8`}>
    <div className="border-border flex flex-wrap items-end justify-between gap-4 border-b pb-6">
      <div>
        <h1 className="text-foreground font-serif text-3xl italic md:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="font-barlow text-foreground/60 mt-2 text-sm font-light">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
    <div className="mt-8">{children}</div>
  </div>
);
