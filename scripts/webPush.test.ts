// Phone alerts for parents (owner, 9 Dec 2026): the Web Push sender (supabase/functions/_lib/web-push.ts) and the
// parent page's pure rules (src/lib/parentAlerts.ts), and what one alert says (supabase/functions/_lib/parent-alert.ts).
//
// The encryption is checked against RFC 8291's worked example (Appendix A): same keys, same salt, the same bytes out.
// A second check decrypts a normal (random) message the way a phone does.
import { describe, expect, test } from "bun:test";
import {
  allowedEndpoint, b64url, encryptPayload, jwkFromRaw, makeVapidKeys, pushOutcome, unb64url, vapidHeader,
} from "../supabase/functions/_lib/web-push.ts";
import { pushPayload } from "../supabase/functions/_lib/parent-alert.ts";
import { alertsSetup, familyShareText, keyBytes } from "../src/lib/parentAlerts.ts";

const enc = new TextEncoder();

const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  out: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}

/** What the phone does with the body (RFC 8291 section 3.4, from the receiver's side). */
async function phoneDecrypt(body: Uint8Array, uaPair: CryptoKeyPair, auth: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const senderPublic = body.slice(21, 21 + idlen);
  const sealed = body.slice(21 + idlen);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", uaPair.publicKey));
  const sender = await crypto.subtle.importKey("raw", senderPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: sender }, uaPair.privateKey, 256));
  const info = new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPublic, ...senderPublic]);
  const ikm = await hkdf(auth, shared, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, sealed));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe("message encryption (RFC 8291)", () => {
  test("RFC 8291 Appendix A: the same bytes", async () => {
    const out = await encryptPayload({ p256dh: RFC.uaPublic, auth: RFC.auth }, enc.encode(RFC.plaintext), {
      senderJwk: jwkFromRaw(unb64url(RFC.asPrivate), unb64url(RFC.asPublic)),
      salt: unb64url(RFC.salt),
    });
    expect(b64url(out)).toBe(RFC.out);
  });

  test("a real message: the phone reads it back, Vietnamese included", async () => {
    const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const sub = { p256dh: b64url(await crypto.subtle.exportKey("raw", ua.publicKey)), auth: b64url(auth) };
    const text = JSON.stringify({ title: "Báo cáo mới của bé Ánh", url: "/r/0123456789abcdef0123456789abcdef" });
    const a = await encryptPayload(sub, enc.encode(text));
    const b = await encryptPayload(sub, enc.encode(text));
    expect(b64url(a)).not.toBe(b64url(b)); // new key and salt every time
    expect(await phoneDecrypt(a, ua, auth)).toBe(text);
  });

  test("a broken subscription is refused, not sent", async () => {
    await expect(encryptPayload({ p256dh: "AAAA", auth: RFC.auth }, enc.encode("x"))).rejects.toThrow();
    await expect(encryptPayload({ p256dh: RFC.uaPublic, auth: "AAAA" }, enc.encode("x"))).rejects.toThrow();
  });
});

describe("VAPID", () => {
  test("the JWT is ES256 over the push service's origin and verifies with the public key", async () => {
    const keys = await makeVapidKeys();
    expect(unb64url(keys.publicKey).length).toBe(65);
    const now = Date.UTC(2026, 11, 9, 12);
    const h = await vapidHeader("https://web.push.apple.com/QGuR2x8?x=1", keys, "https://hanoienglish.com", now);
    const m = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
    expect(m).not.toBeNull();
    const [, head, body, sig, k] = m!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(new TextDecoder().decode(unb64url(head)))).toEqual({ typ: "JWT", alg: "ES256" });
    const claims = JSON.parse(new TextDecoder().decode(unb64url(body)));
    expect(claims).toEqual({ aud: "https://web.push.apple.com", exp: now / 1000 + 12 * 3600, sub: "https://hanoienglish.com" });
    const pub = await crypto.subtle.importKey("raw", unb64url(keys.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, unb64url(sig), enc.encode(`${head}.${body}`));
    expect(good).toBe(true);
  });
});

describe("where alerts may go", () => {
  test("the big push services only, https, no port", () => {
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/abc:def",
      "https://web.push.apple.com/QGuR2x8",
      "https://updates.push.services.mozilla.com/wpush/v2/gAAA",
      "https://wns2-sg2p.notify.windows.com/w/?token=x",
    ]) expect(allowedEndpoint(ok)).toBe(true);
    for (const bad of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com:8443/x",
      "https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://169.254.169.254/latest",
      "not a url",
    ]) expect(allowedEndpoint(bad)).toBe(false);
  });

  test("what a push service's answer means", () => {
    expect(pushOutcome(201)).toBe("ok");
    expect(pushOutcome(410)).toBe("gone");
    expect(pushOutcome(404)).toBe("gone");
    expect(pushOutcome(429)).toBe("retry");
    expect(pushOutcome(503)).toBe("retry");
    expect(pushOutcome(403)).toBe("failed");
    expect(pushOutcome(400)).toBe("failed");
  });
});

describe("the parent page", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  const IPHONE_ZALO = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/526 ZaloTheme/light ZaloLanguage/vn";
  const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const ANDROID_ZALO = "Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Zalo android/12100727 ZaloTheme/light ZaloLanguage/vi";
  const FB = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0]";
  const can = { push: true, standalone: false, permission: "default" as NotificationPermission };

  test("inside Zalo: open it in the phone's own browser first", () => {
    expect(alertsSetup(IPHONE_ZALO, can).step).toBe("open-in-browser");
    expect(alertsSetup(ANDROID_ZALO, can).step).toBe("open-in-browser");
    expect(alertsSetup(FB, can).step).toBe("open-in-browser");
  });

  test("iPhone in Safari: add to the home screen first; from the home screen: turn on", () => {
    expect(alertsSetup(IPHONE, { ...can, push: false }).step).toBe("add-to-home-screen");
    expect(alertsSetup(IPHONE, can).step).toBe("add-to-home-screen");
    expect(alertsSetup(IPHONE, { ...can, standalone: true }).step).toBe("turn-on");
  });

  test("Android Chrome: turn on straight away; refused before: how to allow again; no push at all: says so", () => {
    expect(alertsSetup(ANDROID, can).step).toBe("turn-on");
    expect(alertsSetup(ANDROID, { ...can, permission: "denied" }).step).toBe("blocked");
    expect(alertsSetup(ANDROID, { ...can, push: false }).step).toBe("unsupported");
  });

  test("the key the page subscribes with is the server's 65 bytes", () => {
    const k = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    const bytes = keyBytes(k);
    expect(bytes.length).toBe(65);
    expect(b64url(bytes)).toBe(k);
  });

  test("the message the school sends once names the child, carries the link and says how to turn alerts on", () => {
    const t = familyShareText("Nguyễn Minh Anh", "https://user.hanoienglish.com/r/0123456789abcdef0123456789abcdef");
    expect(t).toContain("Nguyễn Minh Anh");
    expect(t).toContain("https://user.hanoienglish.com/r/0123456789abcdef0123456789abcdef");
    expect(t).toMatch(/Bật thông báo/);
    expect(t).toMatch(/Safari|Chrome/);
  });

  test("the alert: Vietnamese first, the page to open, one alert per report", () => {
    const p = pushPayload({ studentName: "Minh Anh", className: "Jupiter 1", lessonDate: "2026-12-09", token: "0123456789abcdef0123456789abcdef", reportId: "r1" });
    expect(p.title).toBe("Báo cáo buổi học mới · Minh Anh");
    expect(p.body).toContain("Jupiter 1");
    expect(p.body).toContain("09/12");
    expect(p.url).toBe("/r/0123456789abcdef0123456789abcdef");
    expect(p.tag).toBe("report-r1");
    expect(JSON.stringify(p).length).toBeLessThan(1000);
  });
});
