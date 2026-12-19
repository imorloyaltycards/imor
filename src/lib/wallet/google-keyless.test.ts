import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../rewards", () => ({ availableRewards: async () => [], rewardLine: () => "" }));

const WALLET = "imor-preview-wallet@proj.iam.gserviceaccount.com";

describe("Google Wallet keyless mode (ADC + IAM Credentials)", () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  beforeEach(() => {
    vi.resetModules();
    calls.length = 0;
    delete process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_FILE;
    delete process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_B64;
    process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL = WALLET;
    process.env.GOOGLE_WALLET_ISSUER_ID = "123";
    process.env.APP_URL = "https://preview.example";
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.startsWith("http://metadata.google.internal")) return Response.json({ access_token: "runtime-token", expires_in: 3600 });
      if (url.endsWith(":signJwt")) return Response.json({ keyId: "k", signedJwt: "signed.jwt.value" });
      if (url.endsWith(":generateAccessToken")) return Response.json({ accessToken: "wallet-token", expireTime: new Date(Date.now() + 3600e3).toISOString() });
      return Response.json({});
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is configured without any key file", async () => {
    const g = await import("./google");
    expect(g.googleConfigured()).toBe(true);
  });

  it("signs the save link through signJwt as the Wallet account, using the runtime account's token", async () => {
    const g = await import("./google");
    const b = { slug: "larks-cafe", name: "Larks", reward_text: "Coffee", mode: "stamps", stamps_required: 9, points_required: 100, points_per_visit: 10, brand_color: "#222222", accent_color: "#eeeeee" } as never;
    const c = { id: "11111111-2222-3333-4444-555555555555", first_name: "Sam", stamps: 3, points: 0, rewards: 0, code: "X", totp_secret: "JBSWY3DPEHPK3PXP" } as never;
    const url = await g.saveUrl(b, c);
    expect(url).toBe("https://pay.google.com/gp/v/save/signed.jwt.value");
    const sign = calls.find((x) => x.url.endsWith(":signJwt"))!;
    expect(sign.url).toContain(encodeURIComponent(WALLET));
    expect((sign.init!.headers as Record<string, string>).authorization).toBe("Bearer runtime-token");
    const claims = JSON.parse(JSON.parse(String(sign.init!.body)).payload);
    expect(claims).toMatchObject({ iss: WALLET, aud: "google", typ: "savetowallet", origins: ["https://preview.example"] });
  });

  it("a key file, when present, still wins (live is unchanged)", async () => {
    process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_B64 = Buffer.from("{}").toString("base64");
    const g = await import("./google");
    expect(g.googleConfigured()).toBe(true);
    await g.saveUrl({ slug: "x", name: "x", reward_text: "x", mode: "stamps", stamps_required: 9, points_required: 1, points_per_visit: 1, brand_color: "#000000", accent_color: "#ffffff" } as never, { id: "a", first_name: "a", stamps: 0, points: 0, rewards: 0, code: "a", totp_secret: "JBSWY3DPEHPK3PXP" } as never).catch(() => {});
    expect(calls.some((x) => x.url.includes("iamcredentials"))).toBe(false);
  });
});
