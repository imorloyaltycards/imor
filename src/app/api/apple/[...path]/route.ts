import { one, q } from "@/lib/db";
import { safeEqual } from "@/lib/crypto";
import { getBusiness, type Card } from "@/lib/store";
import { appleConfigured } from "@/lib/wallet";
import { buildPkpass } from "@/lib/wallet/apple";
import { learnAppUrl } from "@/lib/url";

/**
 * Apple Wallet web service (PassKit). iPhones call these to register for
 * updates and to download the latest version of a card after a stamp.
 * https://developer.apple.com/documentation/walletpasses/adding-a-web-service-to-update-passes
 *
 *   POST   v1/devices/{device}/registrations/{passType}/{serial}
 *   DELETE v1/devices/{device}/registrations/{passType}/{serial}
 *   GET    v1/devices/{device}/registrations/{passType}?passesUpdatedSince=tag
 *   GET    v1/passes/{passType}/{serial}
 *   POST   v1/log
 */

type Ctx = RouteContext<"/api/apple/[...path]">;

async function authedCard(req: Request, serial: string) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^ApplePass\s+/i, "");
  if (!/^[0-9a-f-]{36}$/i.test(serial)) return null;
  const card = await one<Card>("select * from cards where id = $1", [serial]);
  if (!card?.apple_auth_token || !safeEqual(card.apple_auth_token, token)) return null;
  return card;
}

const passTypeOk = (p: string) => p === process.env.APPLE_PASS_TYPE_ID;

export async function POST(req: Request, ctx: Ctx) {
  if (!appleConfigured()) return new Response(null, { status: 404 });
  const p = (await ctx.params).path;
  if (p[0] === "v1" && p[1] === "log") {
    const body = await req.json().catch(() => ({}));
    console.log("[apple-log]", JSON.stringify(body).slice(0, 2000));
    return new Response(null, { status: 200 });
  }
  if (p[0] === "v1" && p[1] === "devices" && p[3] === "registrations" && p.length === 6) {
    const [, , device, , passType, serial] = p;
    if (!passTypeOk(passType)) return new Response(null, { status: 404 });
    const card = await authedCard(req, serial);
    if (!card) return new Response(null, { status: 401 });
    const { pushToken } = (await req.json().catch(() => ({}))) as { pushToken?: string };
    if (!pushToken) return new Response(null, { status: 400 });
    const existing = await one("select 1 from apple_registrations where device_id = $1 and card_id = $2", [device, card.id]);
    await q(
      `insert into apple_registrations (device_id, push_token, card_id) values ($1,$2,$3)
       on conflict (device_id, card_id) do update set push_token = excluded.push_token`,
      [device, pushToken, card.id],
    );
    console.log("[apple] registered", card.id.slice(0, 8), existing ? "again" : "new");
    return new Response(null, { status: existing ? 200 : 201 });
  }
  return new Response(null, { status: 404 });
}

export async function DELETE(req: Request, ctx: Ctx) {
  if (!appleConfigured()) return new Response(null, { status: 404 });
  const p = (await ctx.params).path;
  if (p[0] === "v1" && p[1] === "devices" && p[3] === "registrations" && p.length === 6) {
    const [, , device, , passType, serial] = p;
    if (!passTypeOk(passType)) return new Response(null, { status: 404 });
    const card = await authedCard(req, serial);
    if (!card) return new Response(null, { status: 401 });
    await q("delete from apple_registrations where device_id = $1 and card_id = $2", [device, card.id]);
    return new Response(null, { status: 200 });
  }
  return new Response(null, { status: 404 });
}

export async function GET(req: Request, ctx: Ctx) {
  if (!appleConfigured()) return new Response(null, { status: 404 });
  await learnAppUrl();
  const p = (await ctx.params).path;

  // Which of this device's cards changed?
  if (p[0] === "v1" && p[1] === "devices" && p[3] === "registrations" && p.length === 5) {
    const [, , device, , passType] = p;
    if (!passTypeOk(passType)) return new Response(null, { status: 404 });
    const since = new URL(req.url).searchParams.get("passesUpdatedSince");
    const rows = await q<{ id: string; updated_at: Date | string }>(
      `select c.id, c.updated_at from apple_registrations r join cards c on c.id = r.card_id
        where r.device_id = $1 ${since ? "and date_trunc('milliseconds', c.updated_at) > to_timestamp($2::double precision / 1000)" : ""}`,
      since ? [device, Number(since) || 0] : [device],
    );
    if (!rows.length) return new Response(null, { status: 204 });
    const last = Math.max(...rows.map((r) => new Date(r.updated_at).getTime()));
    return Response.json({ serialNumbers: rows.map((r) => r.id), lastUpdated: String(last) });
  }

  // Latest version of one card.
  if (p[0] === "v1" && p[1] === "passes" && p.length === 4) {
    const [, , passType, serial] = p;
    if (!passTypeOk(passType)) return new Response(null, { status: 404 });
    const card = await authedCard(req, serial);
    if (!card) return new Response(null, { status: 401 });
    const b = (await getBusiness(card.business_id))!;
    const buf = await buildPkpass(b, { ...card, apple_auth_token: card.apple_auth_token! });
    return new Response(new Uint8Array(buf), {
      headers: {
        "content-type": "application/vnd.apple.pkpass",
        "last-modified": new Date(card.updated_at).toUTCString(),
      },
    });
  }
  return new Response(null, { status: 404 });
}
