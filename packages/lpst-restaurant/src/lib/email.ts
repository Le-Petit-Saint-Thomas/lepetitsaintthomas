// The forms' check before they send: something@domain.tld, no spaces. The
// API checks again, more strictly. Any address a visitor can actually use
// must pass: a `+` (jeanne+resto@gmail.com) and long endings (.studio).
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const isEmail = (value: string): boolean => EMAIL.test(value.trim());
