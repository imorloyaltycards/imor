import { getCard } from "@/lib/store";
import { totp } from "@/lib/crypto";

/** Current QR value for the web card. Google cards get the rotating code. */
export async function GET(_req: Request, ctx: RouteContext<"/api/card/[id]/qr">) {
  const card = await getCard((await ctx.params).id);
  if (!card) return Response.json({ error: "not found" }, { status: 404 });
  const value = card.wallet === "google" ? `IMOR:${card.code}:${totp(card.totp_secret)}` : `IMOR:${card.code}`;
  return Response.json({ value, code: card.code }, { headers: { "cache-control": "no-store" } });
}
