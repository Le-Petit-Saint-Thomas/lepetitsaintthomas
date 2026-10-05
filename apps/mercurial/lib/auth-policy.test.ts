import { describe, expect, test } from "vitest";
import {
  hasGoogleVerifiedEmailEvidence,
  isAllowedEmail,
  isAuthorizedStoredUser,
  validateGoogleUser,
} from "../../../libs/mercurial/auth/policy";

describe("politique d'accès Google", () => {
  test("accepte le domaine exact sans tenir compte de la casse", () => {
    expect(isAllowedEmail("Employe@LePetitSaintThomas.com")).toBe(true);
    expect(
      validateGoogleUser({
        email: "Employe@LePetitSaintThomas.com",
        emailVerified: true,
        profile: { verified_email: true },
      })
    ).toBeUndefined();
  });

  test("refuse les domaines différents et les suffixes ressemblants", () => {
    expect(isAllowedEmail("employe@example.com")).toBe(false);
    expect(isAllowedEmail("employe@lepetitsaintthomas.com.evil.test")).toBe(false);
    expect(isAllowedEmail("employe@evil-lepetitsaintthomas.com")).toBe(false);
    expect(
      validateGoogleUser({
        email: "employe@lepetitsaintthomas.com.evil.test",
        emailVerified: true,
        profile: { verified_email: true },
      })?.error
    ).toBe("email_domain_not_allowed");
  });

  test("exige une preuve de vérification fournie par Google", () => {
    expect(
      hasGoogleVerifiedEmailEvidence(
        { emailVerified: true },
        { verified_email: false }
      )
    ).toBe(false);
    expect(
      validateGoogleUser({
        email: "employe@lepetitsaintthomas.com",
        emailVerified: true,
        profile: {},
      })?.error
    ).toBe("email_not_verified");
  });

  test("un enregistrement existant ne suffit pas sans compte Google autorisé", () => {
    expect(
      isAuthorizedStoredUser(
        { email: "employe@lepetitsaintthomas.com", emailVerified: true },
        false
      )
    ).toBe(false);
    expect(
      isAuthorizedStoredUser(
        { email: "employe@example.com", emailVerified: true },
        true
      )
    ).toBe(false);
    expect(
      isAuthorizedStoredUser(
        { email: "employe@lepetitsaintthomas.com", emailVerified: true },
        true
      )
    ).toBe(true);
  });
});
