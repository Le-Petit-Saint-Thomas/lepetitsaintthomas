import { assessmentIdentitySchema, type AssessmentIdentity } from "../contracts";
import { ExtractionError } from "./errors";

const MAX_POSTAL_CONFIG_BYTES = 64 * 1024;
const restaurantSpellings = [
  ["Le Petit Saint Thomas", "Le Petit St Thomas"],
  ["SARL Le Petit Saint Thomas", "SARL Le Petit St Thomas"],
] as const;
const nameKey = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const invalidConfiguration = () =>
  new ExtractionError("suspended", "Buyer postal identity configuration is invalid");
type BuyerIdentityEnvironment = Partial<Pick<
  NodeJS.ProcessEnv,
  "MERCURIAL_BUYER_NAMES" | "MERCURIAL_BUYER_TAX_IDS" | "MERCURIAL_BUYER_POSTAL_IDENTITIES"
>>;

export function configuredAssessmentIdentity(
  environment: BuyerIdentityEnvironment = {
    MERCURIAL_BUYER_NAMES: process.env.MERCURIAL_BUYER_NAMES,
    MERCURIAL_BUYER_TAX_IDS: process.env.MERCURIAL_BUYER_TAX_IDS,
    MERCURIAL_BUYER_POSTAL_IDENTITIES: process.env.MERCURIAL_BUYER_POSTAL_IDENTITIES,
  },
): AssessmentIdentity {
  const configured = (environment.MERCURIAL_BUYER_NAMES ?? "")
    .split("|")
    .map((value) => value.trim())
    .filter(Boolean);
  const identity: AssessmentIdentity = {
    buyerNames: [
      ...configured,
      ...restaurantSpellings.map(([full]) => full),
      ...restaurantSpellings.map(([, abbreviated]) => abbreviated),
    ],
    buyerTaxIds: (environment.MERCURIAL_BUYER_TAX_IDS ?? "")
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean),
  };
  const setting = environment.MERCURIAL_BUYER_POSTAL_IDENTITIES;
  if (setting && Buffer.byteLength(setting, "utf8") > MAX_POSTAL_CONFIG_BYTES)
    throw invalidConfiguration();
  if (!setting?.trim()) return identity;

  let records: unknown;
  try {
    records = JSON.parse(setting);
  } catch {
    throw invalidConfiguration();
  }
  const parsed = assessmentIdentitySchema.safeParse({
    ...identity,
    buyerPostalIdentities: records,
  });
  if (!parsed.success) throw invalidConfiguration();
  // These exact spellings describe the already confirmed restaurant. A postal
  // alias inherits only its own full-name record, never another buyer's address.
  const expanded = assessmentIdentitySchema.safeParse({ ...parsed.data,
    buyerPostalIdentities: parsed.data.buyerPostalIdentities?.map(record => ({ ...record,
      buyerNames: [...record.buyerNames, ...restaurantSpellings
        .filter(([full, abbreviated]) => record.buyerNames.some(name => nameKey(name) === nameKey(full))
          && !record.buyerNames.some(name => nameKey(name) === nameKey(abbreviated)))
        .map(([, abbreviated]) => abbreviated)],
    })),
  });
  if (!expanded.success) throw invalidConfiguration();
  return expanded.data;
}
