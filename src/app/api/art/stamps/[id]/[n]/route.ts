import { getBusiness } from "@/lib/store";
import { stampsImage } from "@/lib/wallet/art";

/** Google Wallet hero image: the stamp card with n stamps filled (1032x400 on the card colour). */
export async function GET(_req: Request, ctx: RouteContext<"/api/art/stamps/[id]/[n]">) {
  const { id, n } = await ctx.params;
  const b = /^[0-9a-f-]{36}$/i.test(id) ? await getBusiness(id) : null;
  const count = Number(n);
  if (!b || !Number.isInteger(count) || count < 0 || count > b.stamps_required) return new Response("Not found", { status: 404 });
  const img = await stampsImage(b, count, 1032, 400, { background: b.brand_color });
  return new Response(new Uint8Array(img), { headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" } });
}
