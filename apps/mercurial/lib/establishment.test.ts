import { describe, expect, test } from "vitest";
import { EstablishmentAccessError, assertEstablishmentScope } from "./establishment";

describe("isolement par établissement", () => {
  test("refuse un identifiant d'un autre établissement", () => {
    expect(() => assertEstablishmentScope("est-a", "est-b")).toThrow(EstablishmentAccessError);
    expect(() => assertEstablishmentScope(undefined, "est-b")).toThrow(EstablishmentAccessError);
    expect(() => assertEstablishmentScope("est-b", "est-b")).not.toThrow();
  });
});
