import { learnAppUrl } from "@/lib/url";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { getBusiness, getCard } from "@/lib/store";
import { appleConfigured } from "@/lib/wallet";
import { buildPkpass, newAppleAuthToken } from "@/lib/wallet/apple";
import { track } from "@/lib/metrics";

/** "Add to Apple Wallet": downloads the .pkpass, which iPhone opens straight into Wallet. */
export async function GET(_req: Request, ctx: RouteContext<"/c/[id]/apple">) {
  const { id } = await ctx.params;
  await learnAppUrl();
  const card = await getCard(id);
  if (!card || !appleConfigured()) redirect(`/c/${id}`);
  const b = (await getBusiness(card.business_id))!;
  const token = card.apple_auth_token ?? newAppleAuthToken();
  if (!card.apple_auth_token || card.wallet !== "apple") {
    await q("update cards set wallet = 'apple', apple_auth_token = $2 where id = $1", [card.id, token]);
  }
  track("wallet_apple", b.id, card.id);
  const buf = await buildPkpass(b, { ...card, apple_auth_token: token });
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.apple.pkpass",
      "content-disposition": `attachment; filename="${b.slug}.pkpass"`,
      "cache-control": "no-store",
    },
  });
}
