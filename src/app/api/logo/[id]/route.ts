import { one } from "@/lib/db";

/** Serves a shop's uploaded logo (also used by Google/Apple Wallet, so it must be public). */
export async function GET(_req: Request, ctx: RouteContext<"/api/logo/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const row = await one<{ mime: string; data_b64: string }>("select mime, data_b64 from business_logos where business_id = $1", [id]);
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.data_b64, "base64")), {
    headers: { "content-type": row.mime, "cache-control": "public, max-age=86400" },
  });
}
