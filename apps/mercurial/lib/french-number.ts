/** Parse French numeric input (comma decimal, spaces as thousands). Empty is not counted. */

export type ParsedQuantity = { status: "empty" } | { status: "invalid"; reason: string } | { status: "ok"; value: number };

export function parseFrenchNumber(value: string | number | undefined | null): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (value == null) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const normalized = trimmed.replace(/\s/g, "").replace(",", ".");
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseCountedQuantity(raw: string): ParsedQuantity {
  const trimmed = raw.trim();
  if (!trimmed) return { status: "empty" };
  const parsed = parseFrenchNumber(trimmed);
  if (parsed === undefined) return { status: "invalid", reason: "Saisie numérique invalide." };
  if (parsed < 0) return { status: "invalid", reason: "Une quantité comptée ne peut pas être négative." };
  return { status: "ok", value: parsed };
}
