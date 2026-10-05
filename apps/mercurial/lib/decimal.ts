/** Exact decimal arithmetic for money and quantities. Scale is 8 fraction digits. */

const SCALE = 8;
const BASE = 10n ** BigInt(SCALE);

function parseToUnits(value: string): bigint {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  const match = normalized.match(/^([+-])?(\d+)?(?:\.(\d+))?$/);
  if (!match) throw new Error(`Nombre décimal invalide : ${value}`);
  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2] || "0");
  const fraction = (match[3] || "").slice(0, SCALE).padEnd(SCALE, "0");
  return sign * (whole * BASE + BigInt(fraction));
}

function fromNumber(value: number): bigint {
  if (!Number.isFinite(value)) throw new Error("Nombre décimal invalide.");
  return parseToUnits(value.toString());
}

export class Dec {
  private constructor(readonly units: bigint) {}

  static from(value: number | string | Dec): Dec {
    if (value instanceof Dec) return value;
    if (typeof value === "number") return new Dec(fromNumber(value));
    return new Dec(parseToUnits(value));
  }

  static zero(): Dec {
    return new Dec(0n);
  }

  add(other: number | string | Dec): Dec {
    return new Dec(this.units + Dec.from(other).units);
  }

  sub(other: number | string | Dec): Dec {
    return new Dec(this.units - Dec.from(other).units);
  }

  mul(other: number | string | Dec): Dec {
    return new Dec((this.units * Dec.from(other).units) / BASE);
  }

  div(other: number | string | Dec): Dec {
    const divisor = Dec.from(other);
    if (divisor.units === 0n) throw new Error("Division par zéro.");
    return new Dec((this.units * BASE) / divisor.units);
  }

  neg(): Dec {
    return new Dec(-this.units);
  }

  cmp(other: number | string | Dec): number {
    const delta = this.units - Dec.from(other).units;
    if (delta < 0n) return -1;
    if (delta > 0n) return 1;
    return 0;
  }

  abs(): Dec {
    return this.units < 0n ? this.neg() : this;
  }

  isZero(): boolean {
    return this.units === 0n;
  }

  /** Banker's-independent half-up round to `digits` fraction places. */
  round(digits: number): Dec {
    if (digits < 0 || digits > SCALE) throw new Error("Arrondi hors échelle.");
    const factor = 10n ** BigInt(SCALE - digits);
    const half = factor / 2n;
    const sign = this.units < 0n ? -1n : 1n;
    const abs = this.units < 0n ? -this.units : this.units;
    const rounded = ((abs + half) / factor) * factor;
    return new Dec(sign * rounded);
  }

  toNumber(): number {
    const sign = this.units < 0n ? "-" : "";
    const abs = this.units < 0n ? -this.units : this.units;
    const whole = abs / BASE;
    const fraction = (abs % BASE).toString().padStart(SCALE, "0");
    return Number(`${sign}${whole}.${fraction}`);
  }

  toFixed(digits: number): string {
    return this.round(digits).toNumber().toFixed(digits);
  }

  toJSON(): string {
    return this.toString();
  }

  toString(): string {
    const sign = this.units < 0n ? "-" : "";
    const abs = this.units < 0n ? -this.units : this.units;
    const whole = abs / BASE;
    const fraction = (abs % BASE).toString().padStart(SCALE, "0").replace(/0+$/, "");
    return fraction ? `${sign}${whole}.${fraction}` : `${sign}${whole}`;
  }
}

export function roundMoney(value: number | string | Dec): number {
  return Dec.from(value).round(2).toNumber();
}

export function roundUnitPrice(value: number | string | Dec): number {
  return Dec.from(value).round(8).toNumber();
}

export function roundQuantity(value: number | string | Dec): number {
  return Dec.from(value).round(6).toNumber();
}
