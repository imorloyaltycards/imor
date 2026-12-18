import { redirect } from "next/navigation";
import { q } from "@/lib/db";

/** One-tap unsubscribe from offer emails (the link in every marketing email, and the mail app's Unsubscribe button). */
async function off(id: string) {
  if (/^[0-9a-f-]{36}$/i.test(id)) await q("update cards set marketing_ok = false where id = $1", [id]);
}

export async function GET(_req: Request, ctx: RouteContext<"/c/[id]/email-off">) {
  const { id } = await ctx.params;
  await off(id);
  redirect(`/c/${id}?emails=off`);
}

export async function POST(_req: Request, ctx: RouteContext<"/c/[id]/email-off">) {
  const { id } = await ctx.params;
  await off(id);
  return new Response(null, { status: 200 });
}
