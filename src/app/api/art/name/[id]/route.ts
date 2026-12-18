import { getBusiness } from "@/lib/store";
import { nameImage } from "@/lib/wallet/art";

/** Google Wallet wide logo: the shop's styled name (1280x400, transparent). URL carries ?v=design_version. */
export async function GET(_req: Request, ctx: RouteContext<"/api/art/name/[id]">) {
  const { id } = await ctx.params;
  const b = /^[0-9a-f-]{36}$/i.test(id) ? await getBusiness(id) : null;
  if (!b) return new Response("Not found", { status: 404 });
  const img = await nameImage(b, 1280, 400, { withLogo: true });
  return new Response(new Uint8Array(img), { headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" } });
}
