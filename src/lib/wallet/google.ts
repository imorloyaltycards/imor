import { termsLine } from "../qualify";
import { appUrl } from "../url";
import "server-only";
import fs from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import type { Business, Card } from "../store";
import { availableRewards, rewardLine, type Reward } from "../rewards";
import { progressLabel, rulesOf } from "./shared";

/**
 * Google Wallet loyalty passes.
 *
 * Needs two environment variables (see SETUP.md):
 *   GOOGLE_WALLET_ISSUER_ID            the number shown in the Google Pay & Wallet Console
 *   GOOGLE_WALLET_SERVICE_ACCOUNT_FILE path to the service account JSON key (Cloud Run: mounted from Secret Manager)
 *     or GOOGLE_WALLET_SERVICE_ACCOUNT_B64 the same file, base64 encoded
 *     or GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL for KEYLESS mode (no key file anywhere): the app runs as its Cloud Run
 *       service account (Application Default Credentials from the metadata server) and impersonates this Wallet
 *       account through the IAM Credentials API (generateAccessToken + signJwt). The runtime account needs only
 *       "Service Account Token Creator" on this one Wallet account.
 *
 * One loyalty *class* per shop (its look), one loyalty *object* per customer card.
 * The QR code on the pass rotates every 30 seconds (TOTP), so a screenshot or a
 * shared photo of someone's card stops working almost straight away.
 */

type ServiceAccount = { client_email: string; private_key: string };

export function googleConfigured() {
  return Boolean(
    process.env.GOOGLE_WALLET_ISSUER_ID &&
      (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_FILE || process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_B64 || keylessEmail()),
  );
}

/** Keyless mode: the Wallet service account to impersonate (only when no key file is configured). */
function keylessEmail() {
  if (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_FILE || process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_B64) return null;
  return process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() || null;
}

const WALLET_SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";
const IAM_CREDENTIALS = "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts";
let runtimeCache: { token: string; exp: number } | null = null;

/** Application Default Credentials on Cloud Run: a token for the service's own runtime account, from the metadata server. */
async function runtimeToken() {
  if (runtimeCache && runtimeCache.exp > Date.now() + 60_000) return runtimeCache.token;
  const res = await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", {
    headers: { "Metadata-Flavor": "Google" },
  });
  if (!res.ok) throw new Error(`Metadata token error ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  runtimeCache = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function iamCredentials<T>(email: string, method: "generateAccessToken" | "signJwt", body: unknown): Promise<T> {
  const res = await fetch(`${IAM_CREDENTIALS}/${encodeURIComponent(email)}:${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${await runtimeToken()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`IAM Credentials ${method} error ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

/** Signs a JWT as the Wallet account without ever holding its private key (Google signs it; RS256). */
export async function keylessSignJwt(email: string, claims: Record<string, unknown>) {
  const r = await iamCredentials<{ signedJwt: string }>(email, "signJwt", { payload: JSON.stringify(claims) });
  return r.signedJwt;
}

function sa(): ServiceAccount {
  const file = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_FILE;
  const raw = file
    ? fs.readFileSync(file, "utf8")
    : Buffer.from(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_B64!, "base64").toString("utf8");
  return JSON.parse(raw);
}

const issuer = () => process.env.GOOGLE_WALLET_ISSUER_ID!;

/**
 * WALLET_ID_PREFIX keeps the preview's Google card designs apart from live ones. Without it, a shop with the
 * same web address on preview and live (e.g. larks-cafe) shares one Google class, so saving a design on
 * preview would change the live cards. Set WALLET_ID_PREFIX=preview on the preview service only.
 */
const envPrefix = () => {
  const p = (process.env.WALLET_ID_PREFIX ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  return p ? `${p}_` : "";
};
export const classId = (b: Business) => `${issuer()}.imor_${envPrefix()}${b.slug.replace(/[^a-z0-9]/g, "_")}`;
export const objectId = (c: Card) => `${issuer()}.card_${c.id.replace(/-/g, "")}`;

export function loyaltyClass(b: Business) {
  return {
    id: classId(b),
    issuerName: b.name,
    programName: `${b.name} rewards`,
    programLogo: {
      sourceUri: { uri: b.logo_url || `${appUrl()}/brand/imor-mark.png` },
      contentDescription: { defaultValue: { language: "en-GB", value: `${b.name} logo` } },
    },
    // The shop's name in its chosen font (drawn by us, see art.tsx).
    wideProgramLogo: {
      sourceUri: { uri: `${appUrl()}/api/art/name/${b.id}?v=${b.design_version}` },
      contentDescription: { defaultValue: { language: "en-GB", value: b.name } },
    },
    hexBackgroundColor: b.brand_color,
    countryCode: "GB",
    reviewStatus: "UNDER_REVIEW",
    multipleDevicesAndHoldersAllowedStatus: "ONE_USER_ALL_DEVICES",
    localizedRewardsTier: undefined,
    homepageUri: { uri: `${appUrl()}/${b.slug}`, description: b.name },
  };
}

export function loyaltyObject(b: Business, c: Card, treats: Reward[] = []) {
  const r = rulesOf(b);
  return {
    id: objectId(c),
    classId: classId(b),
    state: "ACTIVE",
    accountId: c.code,
    accountName: c.first_name,
    loyaltyPoints: {
      label: r.mode === "stamps" ? "Stamps" : "Points",
      balance: { string: progressLabel(c, r) },
    },
    secondaryLoyaltyPoints: {
      label: "Rewards ready",
      balance: { int: c.rewards_available },
    },
    // Stamp picture at the bottom of the card front (one image per stamp count, cached).
    ...(r.mode === "stamps"
      ? {
          heroImage: {
            sourceUri: { uri: `${appUrl()}/api/art/stamps/${b.id}/${Math.min(c.stamps, r.stamps_required)}?v=${b.design_version}-${r.stamps_required}` },
            contentDescription: { defaultValue: { language: "en-GB", value: `${progressLabel(c, r)} stamps` } },
          },
        }
      : {}),
    rotatingBarcode: {
      type: "QR_CODE",
      valuePattern: `IMOR:${c.code}:{totp_value_0}`,
      alternateText: c.code,
      totpDetails: {
        periodMillis: "30000",
        algorithm: "TOTP_SHA1",
        parameters: [{ key: c.totp_secret, valueLength: 8 }],
      },
    },
    textModulesData: [
      ...treats.slice(0, 5).map((r, i) => ({
        id: `treat${i}`,
        header: `🎁 ${r.title}`,
        body: [r.message, rewardLine(r) !== r.title ? rewardLine(r).replace(`${r.title} · `, "Use ") : null, "Show your card at the counter."]
          .filter(Boolean)
          .join(" · "),
      })),
      ...(c.message ? [{ id: "news", header: `From ${b.name}`, body: c.message }] : []),
      {
        id: "reward",
        header: "Your reward",
        body:
          (r.mode === "stamps" ? `${b.reward_text} after ${r.stamps_required} stamps` : `${b.reward_text} at ${r.points_required} points`) +
          (termsLine(b) ? `. ${termsLine(b)}` : ""),
      },
      { id: "imor", header: "Powered by iMor", body: "Digital loyalty cards · imor.co.uk" },
    ],
    linksModuleData: {
      uris: [{ id: "card", uri: `${appUrl()}/c/${c.id}`, description: "View my card" }],
    },
  };
}

/** "Add to Google Wallet" link. The class and object are created on first save. */
export async function saveUrl(b: Business, c: Card) {
  const payload = { loyaltyClasses: [loyaltyClass(b)], loyaltyObjects: [loyaltyObject(b, c, await availableRewards(c.id))] };
  const keyless = keylessEmail();
  if (keyless) {
    const jwt = await keylessSignJwt(keyless, {
      iss: keyless,
      aud: "google",
      typ: "savetowallet",
      iat: Math.floor(Date.now() / 1000),
      origins: [appUrl()],
      payload,
    });
    return `https://pay.google.com/gp/v/save/${jwt}`;
  }
  const acct = sa();
  const key = await importPKCS8(acct.private_key, "RS256");
  const jwt = await new SignJWT({
    typ: "savetowallet",
    origins: [appUrl()],
    payload,
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(acct.client_email)
    .setAudience("google")
    .setIssuedAt()
    .sign(key);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

// ---- REST API (to update passes after a stamp, or when the owner changes the look) ----

let tokenCache: { token: string; exp: number } | null = null;

async function accessToken() {
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.token;
  const keyless = keylessEmail();
  if (keyless) {
    const r = await iamCredentials<{ accessToken: string; expireTime: string }>(keyless, "generateAccessToken", { scope: [WALLET_SCOPE], lifetime: "3600s" });
    tokenCache = { token: r.accessToken, exp: Date.parse(r.expireTime) };
    return r.accessToken;
  }
  const acct = sa();
  const key = await importPKCS8(acct.private_key, "RS256");
  const assertion = await new SignJWT({ scope: WALLET_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(acct.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`Google token error ${res.status}: ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

const API = "https://walletobjects.googleapis.com/walletobjects/v1";

async function api(method: string, path: string, body?: unknown) {
  return fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** Push the card's new stamp count to the customer's phone. 404 = not saved to Wallet yet, which is fine. */
/**
 * Push the latest card to Google Wallet. notifyPreference NOTIFY asks Google to show a phone notification
 * when the stamp/points balance changed (Google only notifies for balance fields, max 3 a day per pass,
 * and the setting has to be sent with every update).
 */
export async function updateObject(b: Business, c: Card) {
  const res = await api("PUT", `/loyaltyObject/${encodeURIComponent(objectId(c))}`, {
    ...loyaltyObject(b, c, await availableRewards(c.id)),
    notifyPreference: "NOTIFY",
  });
  if (!res.ok && res.status !== 404) throw new Error(`Google update ${res.status}: ${await res.text()}`);
}

/**
 * A message on the back of the pass. With notify it also pops up as a phone notification:
 * Google allows at most 3 of those per pass per 24 hours, so when the quota is used up we
 * still add the message, just without the alert.
 * Returns "alert" | "quiet" (added without an alert) | "missing" (pass not saved yet).
 */
export async function addMessage(c: Card, header: string, body: string, notify = true): Promise<"alert" | "quiet" | "missing"> {
  const post = (type: string) =>
    api("POST", `/loyaltyObject/${encodeURIComponent(objectId(c))}/addMessage`, {
      message: { id: `m${Date.now()}${Math.random().toString(36).slice(2, 6)}`, header, body, messageType: type },
    });
  let res = await post(notify ? "TEXT_AND_NOTIFY" : "TEXT");
  if (res.status === 404) return "missing";
  if (res.ok) return notify ? "alert" : "quiet";
  const text = await res.text();
  if (notify && (res.status === 429 || /quota/i.test(text))) {
    res = await post("TEXT");
    if (res.ok) return "quiet";
  }
  throw new Error(`Google message ${res.status}: ${text.slice(0, 300)}`);
}

/** Create or update the shop's card design. */
export async function upsertClass(b: Business) {
  const cls = loyaltyClass(b);
  const res = await api("PUT", `/loyaltyClass/${encodeURIComponent(cls.id)}`, cls);
  if (res.status === 404) {
    const created = await api("POST", `/loyaltyClass`, cls);
    if (!created.ok) throw new Error(`Google class create ${created.status}: ${await created.text()}`);
  } else if (!res.ok) {
    throw new Error(`Google class update ${res.status}: ${await res.text()}`);
  }
}
