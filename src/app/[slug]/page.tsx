import { termsLine } from "@/lib/qualify";
import Link from "next/link";
import { learnAppUrl } from "@/lib/url";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import {
  createCard,
  getBusinessBySlug,
  getCard,
  joinStatus,
} from "@/lib/store";
import { PoweredBy } from "@/components/PoweredBy";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { track } from "@/lib/metrics";
import {
  findReferrer,
  flagBusyLink,
  referralAtJoin,
  referralsOn,
} from "@/lib/referral";
import crypto from "node:crypto";
import { one, q } from "@/lib/db";
import { normaliseUkMobile } from "@/lib/phone";
import { phoneVerification } from "@/lib/platform";

/** Customer join page: the counter QR code points here. First name only, one button. */

export async function generateMetadata({
  params,
}: PageProps<"/[slug]">): Promise<Metadata> {
  const b = await getBusinessBySlug((await params).slug);
  return { title: b ? `Join ${b.name} rewards` : "Not found" };
}

export default async function JoinPage({
  params,
  searchParams,
}: PageProps<"/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const ref = sp.r;
  const badPhone = sp.e === "phone";
  await learnAppUrl();
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();

  // Already have a card here on this phone? Go straight to it (no duplicate cards).
  const existing = (await cookies()).get(`imor_card_${b.id}`)?.value;
  if (existing && (await getCard(existing))) redirect(`/c/${existing}`);

  const status = await joinStatus(b);
  const inviter = referralsOn(b) ? await findReferrer(b, ref) : null;
  track("join_page_view", b.id);

  async function join(formData: FormData) {
    "use server";
    const name = String(formData.get("first_name") ?? "").trim();
    const phone = normaliseUkMobile(formData.get("phone"));
    const r0 = formData.get("r");
    const back = `/${slug}?e=phone${typeof r0 === "string" && /^[a-z2-9]{8}$/.test(r0) ? `&r=${r0}` : ""}`;
    const biz = await getBusinessBySlug(slug);
    if (!biz || !name) redirect(`/${slug}`);
    if (!phone) redirect(back);
    const st = await joinStatus(biz);
    if (!st.ok) redirect(`/${slug}`);
    // A random id for this phone, so a referral from the same phone doesn't count.
    const jar = await cookies();
    let deviceId = jar.get("imor_dev")?.value ?? null;
    if (!deviceId || !/^[a-f0-9]{32}$/.test(deviceId)) {
      deviceId = crypto.randomBytes(16).toString("hex");
      jar.set("imor_dev", deviceId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 400,
        path: "/",
      });
    }
    const referrer = await findReferrer(biz, formData.get("r"));
    // Same number already on a card here? Unverified, so never merge: make the card, flag it for the owner.
    const dup = await one<{ id: string; first_name: string }>(
      "select id, first_name from cards where business_id = $1 and phone = $2 order by created_at limit 1",
      [biz.id, phone],
    );
    const r = referralAtJoin(
      biz,
      referrer,
      deviceId,
      name,
      Boolean(dup),
      phone,
    );
    const card = await createCard(biz, name, {
      referredBy: r.referredBy,
      referralState: r.state,
      deviceId,
      phone,
      marketing: formData.get("marketing") === "1",
    });
    if (referrer && r.referredBy) await flagBusyLink(biz, referrer);
    if (dup)
      await q(
        `insert into alerts (business_id, kind, key, card_id, detail) values ($1, 'phone_duplicate', $2, $3, $4)
         on conflict (business_id, key) do nothing`,
        [
          biz.id,
          `phone_duplicate:${card.id}`,
          card.id,
          `${name} joined with the same mobile number as ${dup.first_name}'s card. Could be a second card or a shared phone.`,
        ],
      );
    jar.set(`imor_card_${biz.id}`, card.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 400,
      path: "/",
    });
    // When mobile verification is switched on (platform), new customers verify straight after joining.
    redirect(
      (await phoneVerification()).enabled
        ? `/c/${card.id}/verify?new=1`
        : `/c/${card.id}?new=1`,
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-10 pt-10">
      <div className="flex justify-center">
        <LoyaltyCard
          look={b}
          stamps={Math.min(b.welcome_stamps, b.stamps_required)}
        />
      </div>

      <h1 className="mt-10 text-center font-display text-3xl font-semibold leading-tight">
        Get your {b.name} card
      </h1>
      <p className="mt-2 text-center text-lg text-ink-soft">
        {b.mode === "stamps"
          ? `${Math.ceil(b.stamps_required / Math.max(1, b.stamps_per_visit ?? 1))} visits, then ${b.reward_text.toLowerCase()}`
          : `${b.points_per_visit} points a visit · ${b.reward_text} at ${b.points_required} points`}
      </p>
      {termsLine(b) && <p className="mt-1 text-center text-sm text-ink-soft">{termsLine(b)}</p>}

      {status.ok ? (
        <form action={join} className="mt-8 flex flex-col gap-4">
          {inviter && (
            <>
              <input type="hidden" name="r" value={String(ref)} />
              <p className="text-center text-lg">
                💜 {inviter.first_name} invited you
              </p>
            </>
          )}
          <div>
            <label
              htmlFor="first_name"
              className="mb-1.5 block text-left font-medium"
            >
              First name
            </label>
            <input
              id="first_name"
              name="first_name"
              required
              maxLength={30}
              autoComplete="given-name"
              autoCapitalize="words"
              placeholder="e.g. Sam"
              className="field text-xl"
            />
          </div>
          <div>
            <label
              htmlFor="phone"
              className="mb-1.5 block text-left font-medium"
            >
              Mobile number
            </label>
            <input
              id="phone"
              name="phone"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              pattern="[\s()+0-9\-]{10,20}"
              placeholder="07700 900123"
              aria-describedby="phone-help"
              className={`field text-xl ${badPhone ? "border-bad" : ""}`}
            />
            <p
              id="phone-help"
              className={`mt-1.5 text-left text-sm ${badPhone ? "font-medium text-bad" : "text-ink-soft"}`}
            >
              {badPhone
                ? "Please enter a UK mobile number, like 07700 900123."
                : "So your card is yours, and you can get it back on a new phone."}
            </p>
          </div>
          <label className="flex items-start gap-3 rounded-2xl px-1 text-left">
            <input
              type="checkbox"
              name="marketing"
              value="1"
              className="mt-1 h-6 w-6 shrink-0 accent-violet"
            />
            <span className="text-ink-soft">
              Send me the odd offer from {b.name} (optional)
            </span>
          </label>
          <button className="btn-primary w-full py-5 text-xl">
            Get my card
          </button>
          <p className="text-center text-sm text-ink-soft">
            No app. No password. Free.
          </p>
        </form>
      ) : (
        <div className="panel mt-8 text-center text-lg">
          New cards are paused at the moment. Please ask at the counter.
        </div>
      )}

      <a
        href={`/recover/${b.slug}`}
        className="mt-auto pt-10 text-center text-sm text-ink-soft underline-offset-4 hover:underline"
      >
        Already have a card on another phone?
      </a>
      <PoweredBy className="mt-6" />
      <Link
        href="/privacy"
        className="mt-2 text-center text-xs text-ink-soft underline-offset-4 hover:underline"
      >
        Privacy
      </Link>
    </main>
  );
}
