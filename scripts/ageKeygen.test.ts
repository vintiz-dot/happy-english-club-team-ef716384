import { describe, expect, test } from "bun:test";
import {
  ageKeyPairFromSecretBytes,
  bech32Decode,
  extractDriveFolderId,
  generateAgeKeyPair,
  isValidAgeRecipient,
  isValidAgeSecretKey,
  recipientFromAgeSecretKey,
  x25519,
} from "../src/lib/ops/ageKeygen";

const hexToBytes = (hex: string): Uint8Array => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};

const bytesToHex = (b: Uint8Array): string =>
  Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");

describe("RFC 7748 X25519 and age Bech32 keypair generation", () => {
  test("matches RFC 7748 §6.1 Alice/Bob Diffie-Hellman test vectors", () => {
    const alicePriv = hexToBytes("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a");
    const alicePubExpected = "8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a";
    const bobPriv = hexToBytes("5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb");
    const bobPubExpected = "de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f";
    const sharedExpected = "4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742";

    const alicePub = x25519(alicePriv);
    const bobPub = x25519(bobPriv);
    expect(bytesToHex(alicePub)).toBe(alicePubExpected);
    expect(bytesToHex(bobPub)).toBe(bobPubExpected);
    expect(bytesToHex(x25519(alicePriv, bobPub))).toBe(sharedExpected);
    expect(bytesToHex(x25519(bobPriv, alicePub))).toBe(sharedExpected);
  });

  test("generates valid age1 recipient and AGE-SECRET-KEY-1 recovery key that round-trip", () => {
    const pair = generateAgeKeyPair();
    expect(pair.recipient.startsWith("age1")).toBe(true);
    expect(pair.secretKey.startsWith("AGE-SECRET-KEY-1")).toBe(true);
    expect(isValidAgeRecipient(pair.recipient)).toBe(true);
    expect(isValidAgeSecretKey(pair.secretKey)).toBe(true);
    expect(recipientFromAgeSecretKey(pair.secretKey)).toBe(pair.recipient);

    // Tampering a single character invalidates the Bech32 checksum
    const last = pair.recipient.slice(-1) === "q" ? "p" : "q";
    expect(isValidAgeRecipient(pair.recipient.slice(0, -1) + last)).toBe(false);
    expect(isValidAgeRecipient(pair.recipient.toUpperCase())).toBe(false);
    expect(isValidAgeSecretKey(pair.secretKey.toLowerCase())).toBe(false);
  });

  test("deterministic ageKeyPairFromSecretBytes produces 32-byte Bech32 payloads", () => {
    const seed = new Uint8Array(32).fill(0x42);
    const pair = ageKeyPairFromSecretBytes(seed);
    expect(bech32Decode(pair.recipient)?.bytes.length).toBe(32);
    expect(bech32Decode(pair.secretKey)?.bytes.length).toBe(32);
    expect(recipientFromAgeSecretKey(pair.secretKey)).toBe(pair.recipient);
  });

  test("extracts Google Drive folder and Shared Drive IDs cleanly from URLs or bare IDs", () => {
    expect(extractDriveFolderId("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQr_StUv?usp=drive_link"))
      .toBe("1AbCdEfGhIjKlMnOpQr_StUv");
    expect(extractDriveFolderId("https://drive.google.com/drive/u/2/folders/0APsharedDrive998877"))
      .toBe("0APsharedDrive998877");
    expect(extractDriveFolderId("  1BareFolderId12345  ")).toBe("1BareFolderId12345");
    expect(extractDriveFolderId("")).toBe("");
  });
});
