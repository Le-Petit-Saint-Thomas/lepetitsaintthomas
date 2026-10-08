import type { BuyerLegalIdentifier, BuyerPostalIdentity } from "../contracts";

const compact = (text: string) => text.toUpperCase().replace(/[ .-]/g, "");

/** Consume one entire labelled field. A number's shape alone never supplies its
 * source kind, and residue cannot be discarded as harmless identity metadata. */
export function buyerLegalField(text: string): BuyerLegalIdentifier | null {
  const value = text.normalize("NFKC").trim();
  const registration = value.match(/^(SIREN|SIRET)\s*:?\s*(\d(?:[ .-]*\d)*)$/i);
  if (registration) {
    const kind = registration[1]!.toLowerCase() as "siren" | "siret";
    const number = compact(registration[2]!);
    return number.length === (kind === "siren" ? 9 : 14) ? { kind, value: number } : null;
  }
  const vat = value.match(/^(?:(?:N[°O.]?\s*)?ID\s+|N[°O.]?\s*(?:DE\s+)?|NUM[EÉ]RO\s+DE\s+)?(?:TVA|VAT)(?:\s+INTRACOM(?:MUNAUTAIRE)?)?\s*:?\s*(FR[ .-]*[A-Z0-9]{2}[ .-]*\d(?:[ .-]*\d){8})$/i);
  return vat ? { kind: "fr_vat", value: compact(vat[1]!) } : null;
}

/** Establish entity membership, never an unverified establishment identity.
 * Known same-kind values take precedence over a shared company prefix. */
export function buyerLegalFieldsAgree(ids: readonly BuyerLegalIdentifier[], record: BuyerPostalIdentity): boolean {
  if (!ids.length) return true;
  if (!record.legalIds?.length) return false;
  if (ids.some(id => new Set(ids.filter(other => other.kind === id.kind).map(other => other.value)).size > 1)) return false;
  return ids.every(id => {
    const sameKind = record.legalIds!.filter(known => known.kind === id.kind);
    if (sameKind.length) return sameKind.some(known => known.value === id.value);
    // A SIRET begins with the registered legal entity's SIREN (INSEE c1841).
    // VAT is checked exactly, never guessed from a company number.
    return id.kind === "siret" && record.legalIds!.some(known => known.kind === "siren" && id.value.startsWith(known.value))
      || id.kind === "siren" && record.legalIds!.some(known => known.kind === "siret" && known.value.startsWith(id.value));
  });
}

/** Only a complete postal locality can move a terminal parenthesized article.
 * Preserve postcode and every town word; names and streets use their old rules. */
export function buyerLocality(text: string): string {
  const match = text.normalize("NFKC").trim().match(/^(\d{5})\s+(.+?)\s+\((LA|LE|LES)\)$/i);
  return match ? `${match[1]} ${match[3]} ${match[2]}` : text;
}

/** Overlapping postal spellings belong to one configured legal entity only
 * when every complete nonempty legal/country fact agrees. Names alone cannot
 * resolve competing configured companies or addresses. */
export function sameBuyerLegalIdentity(records: readonly BuyerPostalIdentity[]): boolean {
  const fields = (record: BuyerPostalIdentity) => JSON.stringify({
    ids: (record.legalIds ?? []).map(id => `${id.kind}:${id.value.normalize("NFKC").toUpperCase()}`).sort(),
    countries: record.countryNames.map(country => country.normalize("NFKC").toLowerCase().trim()).sort(),
  });
  return records.length > 0 && Boolean(records[0]!.legalIds?.length)
    && records[0]!.countryNames.some(country => country.trim().length > 0)
    && records.every(record => fields(record) === fields(records[0]!));
}
