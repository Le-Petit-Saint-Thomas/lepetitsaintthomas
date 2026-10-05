const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export function shortDate(value: string | undefined): string {
  if (!value) return "—";

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Date invalide" : date.format(parsed);
}
