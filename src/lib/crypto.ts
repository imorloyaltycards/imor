import "server-only";
import crypto from "node:crypto";

/** Short, unambiguous card code (no 0/O/1/I), e.g. "K7QM-4XHP". */
export function newCardCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) s += abc[bytes[i] % abc.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

export const newTotpSecret = () => crypto.randomBytes(20).toString("hex");

/** RFC 6238 TOTP (SHA-1), matching Google Wallet's rotating barcode. */
export function totp(secretHex: string, at = Date.now(), stepMs = 30_000, digits = 8): string {
  const counter = Math.floor(at / stepMs);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", Buffer.from(secretHex, "hex")).update(buf).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digits).padStart(digits, "0");
}

/** Accept the current code and one step either side (clock drift). */
export function verifyTotp(secretHex: string, value: string, at = Date.now()): boolean {
  return [-1, 0, 1].some((w) => safeEqual(totp(secretHex, at + w * 30_000), value));
}

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(secret, salt, 32);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export function checkSecret(secret: string, stored: string): boolean {
  const [, saltHex, keyHex] = stored.split("$");
  if (!saltHex || !keyHex) return false;
  const key = crypto.scryptSync(secret, Buffer.from(saltHex, "hex"), 32);
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, "hex"));
}

export const sixDigitCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
