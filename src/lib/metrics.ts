import "server-only";
import { q } from "./db";
import { background } from "./background";

export type MetricKind = "join_page_view" | "card_view" | "wallet_google" | "wallet_apple" | "scan_failed";

/**
 * Record a funnel/speed event (enrol time, wallet-save rate, failed scans) for the
 * Larks case study. Never blocks or breaks the page.
 */
export function track(kind: MetricKind, businessId: string | null, cardId: string | null = null, detail: string | null = null) {
  background(async () => {
    try {
      await q("insert into metrics (business_id, card_id, kind, detail) values ($1,$2,$3,$4)", [businessId, cardId, kind, detail]);
    } catch (e) {
      console.error("[metrics]", e);
    }
  });
}
