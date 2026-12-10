/**
 * _lib/parent-pin.ts - the family's 4-digit PIN for signing up from a lesson report link (owner, 10 Dec 2026).
 *
 * Pure and WebCrypto only, so scripts/parentSignup.test.ts runs this same file. The counting of tries and the lock
 * are the database's (parent_pin_try / parent_pin_ok, 20261210170000); this file only says what a PIN may be and
 * how it is kept.
 *
 * Four digits are few, so two things carry the weight: five wrong tries lock the PIN (the database), and the PINs an
 * outsider would try first are refused when a family chooses one. The stored value is PBKDF2-SHA256 with a salt per
 * family, in a table only the service role reads; that keeps a copied table from being read at a glance, no more.
 */

const ITERATIONS = 100_000;

/** The PINs tried first by anyone guessing: one digit four times, the runs, the keypad's column. */
const COMMON = new Set(["1234", "4321", "0123", "3210", "2345", "5678", "6789", "9876", "1212", "2580", "0852", "1122", "1313", "6969"]);

export type PinProblem = "shape" | "easy";

/** null when the PIN may be chosen. */
export function pinProblem(pin: string): PinProblem | null {
  if (!/^[0-9]{4}$/.test(pin)) return "shape";
  if (/^(\d)\1{3}$/.test(pin) || COMMON.has(pin)) return "easy";
  return null;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function unhex(s: string): Uint8Array {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** 16 random bytes as 32 hex. */
export function randomSalt(): string {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

/** PBKDF2-SHA256(pin, salt), 64 hex. */
export async function pinHash(pin: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: ITERATIONS }, key, 256);
  return hex(new Uint8Array(bits));
}

/** Equal, compared without stopping at the first different character. */
export function sameHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
