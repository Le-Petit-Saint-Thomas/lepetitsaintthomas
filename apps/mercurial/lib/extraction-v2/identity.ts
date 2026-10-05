import { assessmentIdentitySchema, type AssessmentIdentity } from "../contracts";
import { ExtractionError } from "./errors";

const MAX_POSTAL_CONFIG_BYTES = 64 * 1024;
const invalidConfiguration = () =>
  new ExtractionError("suspended", "Buyer postal identity configuration is invalid");
type BuyerIdentityEnvironment = Pick<
  NodeJS.ProcessEnv,
  "V2_BUYER_NAMES" | "V2_BUYER_TAX_IDS" | "V2_BUYER_POSTAL_IDENTITIES"
>;

export function configuredAssessmentIdentity(
  environment: BuyerIdentityEnvironment = {
    V2_BUYER_NAMES: process.env.V2_BUYER_NAMES,
    V2_BUYER_TAX_IDS: process.env.V2_BUYER_TAX_IDS,
    V2_BUYER_POSTAL_IDENTITIES: process.env.V2_BUYER_POSTAL_IDENTITIES,
  },
): AssessmentIdentity {
  const configured = (environment.V2_BUYER_NAMES ?? "")
    .split("|")
    .map((value) => value.trim())
    .filter(Boolean);
  const identity: AssessmentIdentity = {
    buyerNames: [
      ...configured,
      "Le Petit Saint Thomas",
      "SARL Le Petit Saint Thomas",
    ],
    buyerTaxIds: (environment.V2_BUYER_TAX_IDS ?? "")
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean),
  };
  const setting = environment.V2_BUYER_POSTAL_IDENTITIES;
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
  return parsed.data;
}
