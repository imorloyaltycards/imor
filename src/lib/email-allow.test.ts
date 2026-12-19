import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { emailAllowed, sendEmail } from "./email";

describe("EMAIL_ALLOW (preview safety net)", () => {
  afterEach(() => {
    delete process.env.EMAIL_ALLOW;
    vi.restoreAllMocks();
  });
  it("only allows listed addresses and @domains", () => {
    process.env.EMAIL_ALLOW = "imorcards@gmail.com, @imor.co.uk";
    expect(emailAllowed("imorcards@gmail.com")).toBe(true);
    expect(emailAllowed("Asif <IMORCARDS@gmail.com>")).toBe(true);
    expect(emailAllowed("hello@imor.co.uk")).toBe(true);
    expect(emailAllowed("customer@gmail.com")).toBe(false);
    expect(emailAllowed("imorcards@gmail.com.evil.com")).toBe(false);
  });
  it("blocked email never reaches the provider", async () => {
    process.env.EMAIL_ALLOW = "imorcards@gmail.com";
    process.env.RESEND_API_KEY = "test";
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
    await sendEmail("customer@gmail.com", "Hi", "x");
    expect(f).not.toHaveBeenCalled();
    delete process.env.RESEND_API_KEY;
  });
  it("live (unset) allows everyone", () => {
    expect(emailAllowed("customer@gmail.com")).toBe(true);
  });
});
