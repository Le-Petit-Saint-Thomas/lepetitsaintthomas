import { describe, expect, it } from "vitest";
import { invoiceFramesAgree } from "./visual-source";

describe("whole labelled invoice date versus invoice reference", () => {
  it.each(["Date facture 01/09/26", "Date facture : 01/09/2026", "Date facture\n01/09/26", "Date facture 2026-09-01"])("keeps the complete matching date field %s out of invoice reference comparison", field => {
    expect(invoiceFramesAgree(`Facture SYN-2026-001\n${field}`, "SYN-2026-001", true, "2026-09-01")).toBe(true);
  });
  it.each([
    "Date facture 02/09/26", "Date facture 31/02/26", "Date facture 01/09/25", "Date facture 01/09/2025",
    "Date facture", "Date facture unreadable", "Date facture 01/09/26 Camille Autre", "Date facture 01/09/26 | Client : Camille Autre",
    "Date facture 01/09/26 ; Facture OTHER-123", "Date facture 01/09/26\nFacture OTHER-123",
    "Client : Camille Autre | Date facture 01/09/26", "Date facture | 01/09/26", "Date facture\n01/09/26 | Client : Camille Autre",
  ])("retains the mismatch or unconsumed content in %s", field => {
    expect(invoiceFramesAgree(`Facture SYN-2026-001\n${field}`, "SYN-2026-001", true, "2026-09-01")).toBe(false);
  });
  it("requires the current invoice date before neutralizing a labelled date", () => {
    expect(invoiceFramesAgree("Facture SYN-2026-001\nDate facture 01/09/26", "SYN-2026-001", true)).toBe(false);
  });
});
