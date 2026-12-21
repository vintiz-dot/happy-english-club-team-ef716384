/**
 * Pure client-side `age` (filippo.io/age v1) X25519 keypair generator, Bech32 validator,
 * and Google Drive folder ID helper for Admin > Fix it / Control center (17 Dec 2026).
 *
 * When an admin sets up encrypted Google Drive backups in the browser, they can generate a
 * real `age1...` public recipient + `AGE-SECRET-KEY-1...` recovery key locally in their browser.
 * The private recovery key never needs to be sent to the server unless the admin explicitly opts
 * into automated Drive restore verification.
 */

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3] as const;

function polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= GEN[i];
    }
  }
  return chk;
}

function hrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >>> 5);
  out.push(0);
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31);
  return out;
}

function convertBits(data: Uint8Array | number[], fromBits: number, toBits: number, pad: boolean): number[] | null {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    if (value < 0 || value >>> fromBits !== 0) return null;
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      out.push((acc >>> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) out.push((acc << (toBits - bits)) & maxv);
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv) !== 0) {
    return null;
  }
  return out;
}

export function bech32Encode(hrp: string, bytes: Uint8Array): string {
  const lowerHrp = hrp.toLowerCase();
  const data = convertBits(bytes, 8, 5, true);
  if (!data) throw new Error("Invalid byte payload for Bech32");
  const values = [...hrpExpand(lowerHrp), ...data, 0, 0, 0, 0, 0, 0];
  const mod = polymod(values) ^ 1;
  const checksum: number[] = [];
  for (let p = 0; p < 6; p++) checksum.push((mod >>> (5 * (5 - p))) & 31);
  return `${lowerHrp}1${[...data, ...checksum].map((d) => CHARSET[d]).join("")}`;
}

export function bech32Decode(str: string): { hrp: string; bytes: Uint8Array } | null {
  const s = str.trim();
  if (!s || (s !== s.toLowerCase() && s !== s.toUpperCase())) return null;
  const lower = s.toLowerCase();
  const pos = lower.lastIndexOf("1");
  if (pos < 1 || pos + 7 > lower.length || lower.length > 96) return null;
  const hrp = lower.slice(0, pos);
  const data: number[] = [];
  for (let i = pos + 1; i < lower.length; i++) {
    const idx = CHARSET.indexOf(lower[i]);
    if (idx < 0) return null;
    data.push(idx);
  }
  if (polymod([...hrpExpand(hrp), ...data]) !== 1) return null;
  const raw = convertBits(data.slice(0, -6), 5, 8, false);
  if (!raw) return null;
  return { hrp, bytes: Uint8Array.from(raw) };
}

// ----------------------------------------------------------------------------------------------- RFC 7748 X25519

const P = (1n << 255n) - 19n;
const A24 = 121665n;

const mod = (n: bigint): bigint => {
  const r = n % P;
  return r < 0n ? r + P : r;
};

function modPow(base: bigint, exp: bigint): bigint {
  let res = 1n;
  let b = mod(base);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) res = mod(res * b);
    b = mod(b * b);
    e >>= 1n;
  }
  return res;
}

function decodeLittleEndian(b: Uint8Array): bigint {
  let n = 0n;
  for (let i = 0; i < 32; i++) n |= BigInt(b[i]) << BigInt(8 * i);
  return n;
}

function encodeLittleEndian(n: bigint): Uint8Array {
  const out = new Uint8Array(32);
  let v = mod(n);
  for (let i = 0; i < 32; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

/** RFC 7748 §5 X25519(k, u), defaulting to the Curve25519 basepoint u = 9. */
export function x25519(scalarBytes: Uint8Array, uBytes?: Uint8Array): Uint8Array {
  if (scalarBytes.length !== 32) throw new Error("X25519 scalar must be 32 bytes");
  const k = Uint8Array.from(scalarBytes);
  k[0] &= 248;
  k[31] &= 127;
  k[31] |= 64;
  const scalar = decodeLittleEndian(k);

  let u = 9n;
  if (uBytes) {
    if (uBytes.length !== 32) throw new Error("X25519 u-coordinate must be 32 bytes");
    const uCopy = Uint8Array.from(uBytes);
    uCopy[31] &= 127;
    u = mod(decodeLittleEndian(uCopy));
  }

  const x1 = u;
  let x2 = 1n;
  let z2 = 0n;
  let x3 = u;
  let z3 = 1n;
  let swap = 0n;

  for (let t = 254n; t >= 0n; t--) {
    const kt = (scalar >> t) & 1n;
    swap ^= kt;
    if (swap) {
      [x2, x3] = [x3, x2];
      [z2, z3] = [z3, z2];
    }
    swap = kt;

    const A = mod(x2 + z2);
    const AA = mod(A * A);
    const B = mod(x2 - z2);
    const BB = mod(B * B);
    const E = mod(AA - BB);
    const C = mod(x3 + z3);
    const D = mod(x3 - z3);
    const DA = mod(D * A);
    const CB = mod(C * B);
    const sum = mod(DA + CB);
    const diff = mod(DA - CB);
    x3 = mod(sum * sum);
    z3 = mod(x1 * mod(diff * diff));
    x2 = mod(AA * BB);
    z2 = mod(E * mod(AA + mod(A24 * E)));
  }
  if (swap) {
    [x2, x3] = [x3, x2];
    [z2, z3] = [z3, z2];
  }
  return encodeLittleEndian(mod(x2 * modPow(z2, P - 2n)));
}

export interface AgeKeyPair {
  /** Public key (`age1...`, safe to store on the server to encrypt backups). */
  recipient: string;
  /** Private decryption key (`AGE-SECRET-KEY-1...`, keep in your password manager). */
  secretKey: string;
}

export function ageKeyPairFromSecretBytes(secret32: Uint8Array): AgeKeyPair {
  if (secret32.length !== 32) throw new Error("age secret key must be 32 bytes");
  const pub = x25519(secret32);
  return {
    recipient: bech32Encode("age", pub).toLowerCase(),
    secretKey: bech32Encode("age-secret-key-", secret32).toUpperCase(),
  };
}

export function generateAgeKeyPair(): AgeKeyPair {
  const secret = new Uint8Array(32);
  crypto.getRandomValues(secret);
  return ageKeyPairFromSecretBytes(secret);
}

export function isValidAgeRecipient(value: string | null | undefined): boolean {
  const s = (value ?? "").trim();
  if (s !== s.toLowerCase()) return false;
  const dec = bech32Decode(s);
  return !!dec && dec.hrp === "age" && dec.bytes.length === 32;
}

export function isValidAgeSecretKey(value: string | null | undefined): boolean {
  const s = (value ?? "").trim();
  if (s !== s.toUpperCase()) return false;
  const dec = bech32Decode(s);
  return !!dec && dec.hrp === "age-secret-key-" && dec.bytes.length === 32;
}

/** Derive the `age1...` recipient corresponding to an `AGE-SECRET-KEY-1...` secret key, or null if invalid. */
export function recipientFromAgeSecretKey(secretKey: string): string | null {
  const s = (secretKey ?? "").trim();
  if (!isValidAgeSecretKey(s)) return null;
  const dec = bech32Decode(s);
  if (!dec) return null;
  return ageKeyPairFromSecretBytes(dec.bytes).recipient;
}

/** Extract a clean Drive Folder / Shared Drive ID from either a full Drive URL or a bare ID. */
export function extractDriveFolderId(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  const m = s.match(/\/folders\/([A-Za-z0-9_-]{3,200})/);
  if (m) return m[1];
  return s;
}
