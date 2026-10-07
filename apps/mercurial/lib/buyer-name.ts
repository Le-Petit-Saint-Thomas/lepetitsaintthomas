const canonical = (value: string) => value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const stThomas = (value: string) => /(?:^|[^\p{L}\p{N}])(?:st|saint)\s+thomas(?=$|[^\p{L}\p{N}])/u
  .test(canonical(value).replace(/[.\p{Pd}]/gu, " "));

/** Exact configured aliases remain valid. The owner permits the St Thomas
 * phrase anywhere in a recipient's full name only for that configured identity. */
export function matchesBuyerName(
  observedName: string | null | undefined,
  configuredAliases: readonly string[],
): boolean {
  const name = canonical(observedName ?? "");
  if (!name) return false;
  if (configuredAliases.some((alias) => canonical(alias) === name)) return true;
  return configuredAliases.some(stThomas) && stThomas(name);
}
