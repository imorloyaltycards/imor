import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { checkSecret, hashSecret, newCardCode, totp, verifyTotp } from "./crypto";

describe("totp", () => {
  // RFC 6238 test vector: secret "12345678901234567890", T=59s -> 94287082
  const secret = Buffer.from("12345678901234567890").toString("hex");
  it("matches the RFC test vector", () => {
    expect(totp(secret, 59_000)).toBe("94287082");
  });
  it("accepts a neighbouring window and rejects garbage", () => {
    expect(verifyTotp(secret, totp(secret, 1_000_000 - 30_000), 1_000_000)).toBe(true);
    expect(verifyTotp(secret, "00000000", 1_000_000)).toBe(false);
  });
});

describe("secrets", () => {
  it("hashes and checks PINs", () => {
    const h = hashSecret("4821");
    expect(checkSecret("4821", h)).toBe(true);
    expect(checkSecret("4822", h)).toBe(false);
  });
  it("makes readable card codes", () => {
    expect(newCardCode()).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});
