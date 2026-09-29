const currency = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function money(value: number | undefined, unitPrice = false): string {
  if (typeof value !== "number") return "—";
  if (unitPrice && value !== 0 && Math.abs(value) < 0.01) {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 3, maximumFractionDigits: 8 }).format(value);
  }
  return currency.format(value);
}

export function mailboxDate(value: string | undefined): string {
  if (!value) return "Jamais";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Inconnue" : date.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

export function formatQuantity(value: number): string {
  return String(value).replace(".", ",");
}
