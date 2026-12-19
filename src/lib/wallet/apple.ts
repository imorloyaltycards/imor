import { termsLine } from "../qualify";
import { appUrl } from "../url";
import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import forge from "node-forge";
import { APPLE_WWDR_G4 } from "./apple-wwdr";
import { PKPass } from "passkit-generator";
import type { Business, Card } from "../store";
import { availableRewards, rewardLine } from "../rewards";
import { nameImage, stampsImage } from "./art";
import { progressLabel, rulesOf, visitsToGo } from "./shared";

/**
 * Apple Wallet store cards (.pkpass).
 *
 * Settings (Pass Type ID pass.uk.co.imor.loyalty, Team J48R8LM2P7, see SETUP.md):
 *   APPLE_TEAM_ID, APPLE_PASS_TYPE_ID
 *   The pass certificate, either as the .p12 Asif exported from Keychain:
 *     APPLE_PASS_P12_FILE (path, e.g. a Secret Manager volume) or APPLE_PASS_P12_B64, plus APPLE_PASS_P12_PASSWORD
 *   or as PEM: APPLE_PASS_CERT_B64 + APPLE_PASS_KEY_B64 (+ APPLE_PASS_KEY_PASSPHRASE)
 *   Apple's WWDR G4 certificate is public and ships with the code (apple-wwdr.ts); APPLE_WWDR_B64 overrides it.
 *
 * Apple has no rotating QR, so Apple cards rely on the other anti-sharing rules:
 * 1 stamp per day, stamps held on our server, and the first name shown to staff.
 */

type Creds = { cert: Buffer; key: Buffer; passphrase?: string; wwdr: Buffer };
let cached: Creds | null | undefined;

function loadCreds(): Creds | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (!process.env.APPLE_TEAM_ID || !process.env.APPLE_PASS_TYPE_ID) return null;
  const wwdr = process.env.APPLE_WWDR_B64
    ? Buffer.from(process.env.APPLE_WWDR_B64, "base64")
    : Buffer.from(APPLE_WWDR_G4);

  const p12File = process.env.APPLE_PASS_P12_FILE?.trim();
  const p12B64 = process.env.APPLE_PASS_P12_B64?.trim();
  if (p12File || p12B64) {
    const der = p12File ? fs.readFileSync(p12File) : Buffer.from(p12B64!, "base64");
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.createBuffer(der.toString("binary"))), (process.env.APPLE_PASS_P12_PASSWORD ?? "").trim());
    const cert = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag]?.[0]?.cert;
    const key = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0]?.key;
    if (!cert || !key) throw new Error("Apple .p12 has no certificate or key");
    cached = { cert: Buffer.from(forge.pki.certificateToPem(cert)), key: Buffer.from(forge.pki.privateKeyToPem(key)), wwdr };
  } else if (process.env.APPLE_PASS_CERT_B64 && process.env.APPLE_PASS_KEY_B64) {
    cached = {
      cert: Buffer.from(process.env.APPLE_PASS_CERT_B64, "base64"),
      key: Buffer.from(process.env.APPLE_PASS_KEY_B64, "base64"),
      passphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
      wwdr,
    };
  }
  return cached;
}

export function appleConfigured() {
  try {
    return loadCreds() !== null;
  } catch (e) {
    console.error("Apple Wallet settings are wrong:", e instanceof Error ? e.message : e);
    return false;
  }
}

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
  const creds = loadCreds();
  if (!creds) throw new Error("Apple Wallet is not configured");
  const r = rulesOf(b);
  const icon = await markPng();
  // The shop's name in its chosen font (with its logo, if uploaded), drawn as the pass logo.
  // Apple's logo area is 160x50 points. Falls back to the plain logo + system-font name if drawing fails.
  let images: Record<string, Buffer>;
  let styledName = true;
  try {
    const [l1, l2, l3] = await Promise.all([nameImage(b, 160, 50, { withLogo: true }), nameImage(b, 320, 100, { withLogo: true }), nameImage(b, 480, 150, { withLogo: true })]);
    images = { "logo.png": l1, "logo@2x.png": l2, "logo@3x.png": l3 };
  } catch (e) {
    console.error("[apple] name image failed", e);
    const logo = await logoBuffer(b);
    images = { "logo.png": logo, "logo@2x.png": logo };
    styledName = false;
  }
  // Stamp cards: the stamp row is a picture across the card (store card strip, 375x144 points).
  if (r.mode === "stamps") {
    try {
      const [s1, s2, s3] = await Promise.all([stampsImage(b, c.stamps, 375, 144), stampsImage(b, c.stamps, 750, 288), stampsImage(b, c.stamps, 1125, 432)]);
      Object.assign(images, { "strip.png": s1, "strip@2x.png": s2, "strip@3x.png": s3 });
    } catch (e) {
      console.error("[apple] stamp image failed", e);
    }
  }
  const hasStrip = "strip.png" in images;

  const pass = new PKPass(
    {
      "icon.png": icon,
      "icon@2x.png": icon,
      ...images,
    },
    {
      wwdr: creds.wwdr,
      signerCert: creds.cert,
      signerKey: creds.key,
      signerKeyPassphrase: creds.passphrase,
    },
    {
      formatVersion: 1,
      passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID!,
      teamIdentifier: process.env.APPLE_TEAM_ID!,
      organizationName: b.name,
      description: `${b.name} loyalty card`,
      serialNumber: c.id,
      ...(styledName ? {} : { logoText: b.name }),
      backgroundColor: hexToRgb(b.brand_color),
      foregroundColor: readableText(b.brand_color),
      labelColor: hexToRgb(b.accent_color),
      webServiceURL: `${appUrl()}/api/apple`,
      authenticationToken: c.apple_auth_token,
    },
  );
  pass.type = "storeCard";
  pass.headerFields.push({ key: "rewards", label: "REWARDS", value: c.rewards_available });
  const progress = {
    key: "progress",
    label: r.mode === "stamps" ? "STAMPS" : "POINTS",
    value: progressLabel(c, r),
    changeMessage: "%@ on your card",
  };
  // With the stamp picture, the count moves to a smaller line (text on top of the picture would hide the stamps).
  if (hasStrip) pass.secondaryFields.push(progress);
  else pass.primaryFields.push(progress);
  pass.secondaryFields.push(
    { key: "name", label: "NAME", value: c.first_name },
    ...(hasStrip ? [] : [{ key: "reward", label: "REWARD", value: b.reward_text }]),
  );
  pass.auxiliaryFields.push(
    hasStrip
      ? { key: "reward", label: "REWARD", value: b.reward_text }
      : { key: "togo", label: "TO GO", value: `${visitsToGo(c, r)} more visits` },
  );
  // Treats: the first one on the front (a change pops up on the lock screen), all of them on the back.
  const treats = await availableRewards(c.id);
  if (treats.length) {
    pass.auxiliaryFields.push({
      key: "treat",
      label: "🎁 TREAT",
      value: treats.length > 1 ? `${treats[0].title} +${treats.length - 1} more` : treats[0].title,
      changeMessage: "🎁 %@",
    });
  }
  pass.backFields.push(
    {
      key: "treats",
      label: "Your treats",
      value: treats.length
        ? treats.map((r) => `🎁 ${rewardLine(r)}${r.message ? `\n${r.message}` : ""}`).join("\n\n") + "\n\nShow your card at the counter."
        : "None right now.",
    },
    // Always present, so a new note from the shop counts as a change and shows on the lock screen.
    // Group promotions are set "quiet": the note still updates, but without a lock-screen alert
    // (Apple: never use change messages for marketing).
    c.message_quiet
      ? { key: "news", label: `From ${b.name}`, value: c.message || "Thanks for visiting!" }
      : { key: "news", label: `From ${b.name}`, value: c.message || "Thanks for visiting!", changeMessage: "%@" },
    ...(termsLine(b) ? [{ key: "terms", label: "How it works", value: termsLine(b)! }] : []),
    { key: "code", label: "Card number", value: c.code },
    { key: "link", label: "Your card online", value: `${appUrl()}/c/${c.id}` },
    { key: "help", label: "Lost your phone?", value: `Add your email on your card page and we can move your ${r.mode === "points" ? "points" : "stamps"} to a new phone.` },
  );
  pass.backFields.push({ key: "imor", label: "Powered by iMor", value: "Digital loyalty cards · imor.co.uk" });
  pass.setBarcodes({ message: `IMOR:${c.code}`, format: "PKBarcodeFormatQR", messageEncoding: "iso-8859-1", altText: `${c.code} · Powered by iMor` });
  return pass.getAsBuffer();
}

/**
 * Tell every iPhone holding this card to fetch the new version.
 * APNs needs HTTP/2 with the pass certificate. Awaited inside the request (not after it),
 * because Cloud Run slows the CPU right down once a response has been sent.
 */
export async function pushUpdate(pushTokens: string[]): Promise<number> {
  if (!pushTokens.length) return 0;
  const creds = loadCreds();
  if (!creds) return 0;
  let accepted = 0;
  const http2 = await import("node:http2");
  const client = http2.connect("https://api.push.apple.com", { cert: creds.cert, key: creds.key, passphrase: creds.passphrase });
  client.on("error", (e) => console.error("[apns] connection error", e.message));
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
            req.on("response", (h) => {
              const status = Number(h[":status"]);
              let body = "";
              req.on("data", (d) => (body += d));
              req.on("end", () => {
                if (status === 200) {
                  accepted++;
                  console.log("[apns] sent", t.slice(0, 8));
                }
                else console.error("[apns] failed", status, t.slice(0, 8), body.slice(0, 200));
                resolve();
              });
            });
            req.on("error", (e) => {
              console.error("[apns] error", t.slice(0, 8), e);
              resolve();
            });
            req.setTimeout(10_000, () => {
              console.error("[apns] timeout", t.slice(0, 8));
              req.close();
              resolve();
            });
            req.end("{}");
          }),
      ),
    );
  } finally {
    client.close();
  }
  return accepted;
}
