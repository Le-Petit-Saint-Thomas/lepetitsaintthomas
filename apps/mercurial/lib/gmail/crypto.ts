import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";

function encryptionKey(): Buffer {
  const configured = process.env.GMAIL_TOKEN_ENCRYPTION_KEY?.trim();
  if (configured) {
    const hex = /^[0-9a-f]{64}$/i.test(configured)
      ? Buffer.from(configured, "hex")
      : Buffer.from(configured, "base64");
    if (hex.length === 32) return hex;
    throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY doit coder 32 octets.");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY est obligatoire en production.");
  }

  // Development and synthetic tests deliberately use a local-only fallback.
  // Production never derives this key from the ordinary auth secret.
  return createHash("sha256").update("invoice-tracker-gmail-development-key").digest();
}

export function encryptMailboxToken(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptMailboxToken(value: string): string {
  const [version, ivEncoded, tagEncoded, ciphertextEncoded] = value.split(".");
  if (version !== VERSION || !ivEncoded || !tagEncoded || !ciphertextEncoded) {
    throw new Error("Jeton Gmail chiffré invalide.");
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, encryptionKey(), Buffer.from(ivEncoded, "base64url"));
    decipher.setAuthTag(Buffer.from(tagEncoded, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertextEncoded, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Jeton Gmail impossible à déchiffrer.");
  }
}

export function hashOAuthState(state: string): string {
  return createHash("sha256").update(state, "utf8").digest("hex");
}
