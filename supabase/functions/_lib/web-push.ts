// Web Push with WebCrypto only (owner, 9 Dec 2026: lesson reports reach parents as phone alerts, free).
// Used by the edge function parent-push; scripts/webPush.test.ts checks it against RFC 8291's own worked example.
//
//   - VAPID (RFC 8292): an ES256 JWT for the push service's origin, signed with the school's key, kept in
//     parent_push_keys (made once by parent-push, never leaves the database except its public half).
//   - Message encryption (RFC 8291, aes128gcm, RFC 8188): one record, so the push service and anyone between see
//     nothing of the text.
//
// No dependencies: Deno and Bun both have WebCrypto, so the same file runs in the function and in the tests.

const enc = new TextEncoder();

export function b64url(bytes: Uint8Array | ArrayBuffer): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unb64url(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

/** The P-256 public key (65 bytes, uncompressed) of a JWK. */
function rawPublicFromJwk(jwk: JsonWebKey): Uint8Array {
  return concat(new Uint8Array([4]), unb64url(String(jwk.x)), unb64url(String(jwk.y)));
}

/** P-256 private JWK from the raw parts (RFC 8291's example gives d and the public point). */
export function jwkFromRaw(d: Uint8Array, pub: Uint8Array): JsonWebKey {
  return { kty: "EC", crv: "P-256", d: b64url(d), x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), ext: true };
}

export interface VapidKeys { publicKey: string; privateJwk: JsonWebKey }

/** A new VAPID key pair: the public half (base64url, 65 bytes) for the browser, the private JWK for the database. */
export async function makeVapidKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: b64url(rawPublicFromJwk(jwk)), privateJwk: { kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y } };
}

/** `vapid t=<jwt>, k=<public key>` for one push service (the endpoint's origin), valid 12 hours. */
export async function vapidHeader(endpoint: string, keys: VapidKeys, subject: string, now = Date.now()): Promise<string> {
  const aud = new URL(endpoint).origin;
  const head = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey("jwk", { ...keys.privateJwk, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  // WebCrypto's ECDSA signature is r||s (64 bytes), which is what a JWT carries.
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64url(sig)}, k=${keys.publicKey}`;
}

export interface Subscription { endpoint: string; p256dh: string; auth: string }

/**
 * RFC 8291: the body to POST, one aes128gcm record. `fixed` is for the RFC's worked example only (its sender key
 * and salt); without it both are new for every message.
 */
export async function encryptPayload(
  sub: Pick<Subscription, "p256dh" | "auth">, plaintext: Uint8Array,
  fixed?: { senderJwk: JsonWebKey; salt: Uint8Array },
): Promise<Uint8Array> {
  const uaPublic = unb64url(sub.p256dh);
  const authSecret = unb64url(sub.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("bad p256dh");
  if (authSecret.length !== 16) throw new Error("bad auth");

  let senderPrivate: CryptoKey, senderPublic: Uint8Array;
  if (fixed) {
    senderPrivate = await crypto.subtle.importKey("jwk", { ...fixed.senderJwk, key_ops: ["deriveBits"] }, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
    senderPublic = rawPublicFromJwk(fixed.senderJwk);
  } else {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
    senderPrivate = pair.privateKey;
    senderPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  }
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, senderPrivate, 256));

  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, senderPublic), 32);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // One record, the last: the text followed by the 0x02 delimiter, no padding.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(plaintext, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([senderPublic.length]), senderPublic, sealed);
}

export type PushOutcome = "ok" | "gone" | "retry" | "failed";

/** What a push service's answer means: 201 delivered; 404/410 the phone dropped the subscription (delete it). */
export function pushOutcome(status: number): PushOutcome {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "gone";
  if (status === 429 || status >= 500) return "retry";
  return "failed";
}

/** POST one message to one phone. Never throws: a network fault is "retry". */
export async function sendPush(
  sub: Subscription, payload: unknown, keys: VapidKeys, subject: string, ttlSeconds = 2 * 24 * 3600,
): Promise<{ outcome: PushOutcome; status: number; detail: string }> {
  try {
    const body = await encryptPayload(sub, enc.encode(JSON.stringify(payload)));
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidHeader(sub.endpoint, keys, subject),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(ttlSeconds),
        Urgency: "normal",
      },
      body,
      signal: AbortSignal.timeout(10_000), // one service that hangs must not hold the alerts behind it
    });
    const detail = res.ok ? "" : (await res.text().catch(() => "")).slice(0, 200);
    return { outcome: pushOutcome(res.status), status: res.status, detail };
  } catch (e) {
    return { outcome: "retry", status: 0, detail: String((e as Error)?.message ?? e).slice(0, 200) };
  }
}

/** Push services the school's alerts may go to (the page refuses any other endpoint, so the function never posts elsewhere). */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.push\.apple\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];
export function allowedEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && endpoint.length <= 1000 && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}
