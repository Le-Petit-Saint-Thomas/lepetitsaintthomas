// Reading a form's fields one at a time, collecting every problem before
// refusing, so the answer lists all of them at once.
import { DateTime, Effect, Option } from 'effect';

import { isJsonNumber, isJsonString, ValidationFailed } from '#app/http.ts';
import type { Issue, JsonObject } from '#app/http.ts';

// A bare address: no display name, brackets, quotes or separators.
const EMAIL = /^[^\s@<>()[\],;:"\\]+@[^\s@.<>()[\],;:"\\]+(?:\.[^\s@.<>()[\],;:"\\]+)+$/u;

export const isEmail = (value: string): boolean => value.length <= 320 && EMAIL.test(value);

/** `YYYY-MM-DD` naming a day that exists (2025-02-30 does not). */
export const isCalendarDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return false;
  }

  const parsed = DateTime.make(`${value}T00:00:00.000Z`);

  return Option.isSome(parsed) && DateTime.formatIsoDateUtc(parsed.value) === value;
};

/** An ISO 8601 instant in UTC, as `Date.prototype.toISOString` writes it. */
export const isInstant = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u.test(value) &&
  !Number.isNaN(Date.parse(value));

export class Fields {
  readonly #body: JsonObject;

  readonly #issues: Issue[] = [];

  constructor(body: JsonObject) {
    this.#body = body;
  }

  issue(name: string, message: string): undefined {
    this.#issues.push({ message, path: [name] });
  }

  /** A string, or an issue; `undefined` only when it is optional and absent. */
  text(
    name: string,
    rules: {
      readonly max?: number;
      readonly min?: number;
      readonly optional?: boolean;
      readonly trim?: boolean;
    } = {}
  ): string | undefined {
    const raw = this.#body[name];

    if (raw === undefined && rules.optional === true) {
      return undefined;
    }

    if (!isJsonString(raw)) {
      return this.issue(name, 'Expected a string');
    }

    const value = rules.trim === true ? raw.trim() : raw;

    if (rules.min !== undefined && value.length < rules.min) {
      return this.issue(name, `Must be at least ${rules.min} characters`);
    }

    if (rules.max !== undefined && value.length > rules.max) {
      return this.issue(name, `Must be at most ${rules.max} characters`);
    }

    return value;
  }

  /** A string that also passes `test`, or an issue with `message`. */
  matching(
    name: string,
    test: (value: string) => boolean,
    message: string,
    rules: { readonly optional?: boolean; readonly trim?: boolean } = {}
  ): string | undefined {
    const value = this.text(name, rules);

    if (value === undefined) {
      return undefined;
    }

    return test(value) ? value : this.issue(name, message);
  }

  /** A whole number above zero. */
  positiveInteger(
    name: string,
    rules: { readonly max?: number; readonly optional?: boolean } = {}
  ): number | undefined {
    const raw = this.#body[name];

    if (raw === undefined && rules.optional === true) {
      return undefined;
    }

    if (!isJsonNumber(raw) || !Number.isInteger(raw) || raw <= 0) {
      return this.issue(name, 'Expected a positive whole number');
    }

    if (rules.max !== undefined && raw > rules.max) {
      return this.issue(name, `Must be at most ${rules.max}`);
    }

    return raw;
  }

  /** Fails with every issue recorded so far, when there is one. */
  get checked(): Effect.Effect<void, ValidationFailed> {
    return this.#issues.length === 0
      ? Effect.void
      : Effect.fail(new ValidationFailed({ issues: this.#issues }));
  }
}
