import { cn } from "@/lib/utils";

type SectionProps = React.HTMLAttributes<HTMLElement> & {
  as?: "section" | "div";
};

export function Section({ as: Tag = "section", className, children, ...rest }: SectionProps) {
  return (
    <Tag
      className={cn(
        "relative w-full px-6 md:px-10 lg:px-[50px]",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function SectionHeading({
  lines,
  className,
}: {
  lines: string[];
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "font-serif text-ink leading-[0.9] text-[clamp(34px,5.4vw,80px)]",
        className,
      )}
    >
      {lines.map((line, i) => (
        <span key={i} className="block">
          {line}
        </span>
      ))}
    </h2>
  );
}
