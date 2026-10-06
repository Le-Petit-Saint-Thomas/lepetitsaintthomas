import path from "node:path";

/** Offline source-proof receipts have no dependency on the retired ledger. */
export function absoluteReceiptPath(relativePath: string): string {
  const root = path.resolve(process.env.MERCURIAL_RECEIPT_STORAGE || path.join(process.cwd(), ".local", "mercurial-receipts"));
  const absolute = path.resolve(root, relativePath);
  if (!absolute.startsWith(`${root}${path.sep}`)) throw new Error("Invalid private receipt path");
  return absolute;
}
