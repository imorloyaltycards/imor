import "server-only";
import { headers } from "next/headers";

/**
 * The site's public address (used in QR codes, wallet passes and links).
 * APP_URL wins if set; otherwise it's learned from the incoming request, so the
 * same build works on the Cloud Run address and on imor.co.uk with no config.
 */
let learned: string | null = null;

export function appUrl(): string {
  return process.env.APP_URL?.trim() || learned || "http://localhost:3000";
}

export async function learnAppUrl(): Promise<string> {
  if (!process.env.APP_URL) {
    try {
      const h = await headers();
      const host = h.get("x-forwarded-host") ?? h.get("host");
      const proto = (h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")).split(",")[0];
      // Once the real domain has been seen, don't fall back to the raw Cloud Run address.
      const isRaw = (x: string) => x.endsWith(".run.app");
      if (host && !(isRaw(host) && learned && !isRaw(learned))) learned = `${proto}://${host}`;
    } catch {
      /* outside a request: keep what we have */
    }
  }
  return appUrl();
}
