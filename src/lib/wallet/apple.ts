import "server-only";
import crypto from "node:crypto";
import { PKPass } from "passkit-generator";
import type { Business, Card } from "../store";
import { progressLabel, rulesOf, visitsToGo } from "./shared";

/**
 * Apple Wallet store cards (.pkpass).
 *
 * Waiting on Apple Developer approval. Once approved, Asif creates a Pass Type ID
 * and certificate (see SETUP.md) and sets:
 *   APPLE_TEAM_ID, APPLE_PASS_TYPE_ID,
 *   APPLE_PASS_CERT_B64, APPLE_PASS_KEY_B64 (PEM, base64), APPLE_PASS_KEY_PASSPHRASE (optional),
 *   APPLE_WWDR_B64 (Apple WWDR G4 certificate, PEM, base64)
 *
 * Apple has no rotating QR, so Apple cards rely on the other anti-sharing rules:
 * 1 stamp per day, stamps held on our server, and the first name shown to staff.
 */

export function appleConfigured() {
  return Boolean(
    process.env.APPLE_TEAM_ID &&
      process.env.APPLE_PASS_TYPE_ID &&
      process.env.APPLE_PASS_CERT_B64 &&
      process.env.APPLE_PASS_KEY_B64 &&
      process.env.APPLE_WWDR_B64,
  );
}

const b64 = (name: string) => Buffer.from(process.env[name] ?? "", "base64");
const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

export const newAppleAuthToken = () => crypto.randomBytes(24).toString("hex");

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

function readableText(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)";
}

async function logoBuffer(b: Business): Promise<Buffer> {
  if (b.logo_url) {
    try {
      const r = await fetch(b.logo_url);
      if (r.ok) return Buffer.from(await r.arrayBuffer());
    } catch {
      /* fall back to the iMor mark */
    }
  }
  return markPng();
}

/** The iMor mark, served from /public (works on Cloudflare, where there is no file system). */
async function markPng(): Promise<Buffer> {
  const r = await fetch(`${appUrl()}/brand/imor-mark.png`);
  if (!r.ok) throw new Error(`Could not load iMor icon: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

export async function buildPkpass(b: Business, c: Card & { apple_auth_token: string }) {
  const r = rulesOf(b);
  const icon = await markPng();
  const logo = await logoBuffer(b);

  const pass = new PKPass(
    {
      "icon.png": icon,
      "icon@2x.png": icon,
      "logo.png": logo,
      "logo@2x.png": logo,
    },
    {
      wwdr: b64("APPLE_WWDR_B64"),
      signerCert: b64("APPLE_PASS_CERT_B64"),
      signerKey: b64("APPLE_PASS_KEY_B64"),
      signerKeyPassphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
    },
    {
      formatVersion: 1,
      passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID!,
      teamIdentifier: process.env.APPLE_TEAM_ID!,
      organizationName: b.name,
      description: `${b.name} loyalty card`,
      serialNumber: c.id,
      logoText: b.name,
      backgroundColor: hexToRgb(b.brand_color),
      foregroundColor: readableText(b.brand_color),
      labelColor: hexToRgb(b.accent_color),
      webServiceURL: `${appUrl()}/api/apple`,
      authenticationToken: c.apple_auth_token,
    },
  );
  pass.type = "storeCard";
  pass.headerFields.push({ key: "rewards", label: "REWARDS", value: c.rewards_available });
  pass.primaryFields.push({
    key: "progress",
    label: r.mode === "stamps" ? "STAMPS" : "POINTS",
    value: progressLabel(c, r),
    changeMessage: "%@ on your card",
  });
  pass.secondaryFields.push(
    { key: "name", label: "NAME", value: c.first_name },
    { key: "reward", label: "REWARD", value: b.reward_text },
  );
  pass.auxiliaryFields.push({ key: "togo", label: "TO GO", value: `${visitsToGo(c, r)} more visits` });
  pass.backFields.push(
    { key: "code", label: "Card number", value: c.code },
    { key: "link", label: "Your card online", value: `${appUrl()}/c/${c.id}` },
    { key: "help", label: "Lost your phone?", value: "Add your email on your card page and we can move your stamps to a new phone." },
  );
  pass.setBarcodes({ message: `IMOR:${c.code}`, format: "PKBarcodeFormatQR", messageEncoding: "iso-8859-1", altText: c.code });
  return pass.getAsBuffer();
}

/**
 * Tell every iPhone holding this card to fetch the new version.
 * APNs needs HTTP/2 with the pass certificate. TODO(apple): confirm node:http2 client
 * support on Cloudflare Workers once Apple approves; if missing, relay through a small Node service.
 */
export async function pushUpdate(pushTokens: string[]) {
  if (!pushTokens.length) return;
  const http2 = await import("node:http2");
  const client = http2.connect("https://api.push.apple.com", {
    cert: b64("APPLE_PASS_CERT_B64"),
    key: b64("APPLE_PASS_KEY_B64"),
    passphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
  });
  try {
    await Promise.all(
      pushTokens.map(
        (t) =>
          new Promise<void>((resolve) => {
            const req = client.request({
              ":method": "POST",
              ":path": `/3/device/${t}`,
              "apns-topic": process.env.APPLE_PASS_TYPE_ID!,
              "apns-push-type": "background",
            });
            req.on("response", () => resolve());
            req.on("error", () => resolve());
            req.end("{}");
          }),
      ),
    );
  } finally {
    client.close();
  }
}
