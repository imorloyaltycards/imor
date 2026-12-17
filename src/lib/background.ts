import "server-only";
import { after } from "next/server";

/**
 * Run work after the response is sent (wallet pass updates, emails).
 * On Cloudflare this maps to waitUntil, so the work isn't cut off.
 * Outside a request (scripts) it just runs.
 */
export function background(fn: () => Promise<unknown>) {
  try {
    after(fn);
  } catch {
    void fn();
  }
}
