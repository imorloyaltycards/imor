import Link from "next/link";
import { learnAppUrl } from "@/lib/url";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { createCard, getBusinessBySlug, getCard, joinStatus } from "@/lib/store";
import { PoweredBy } from "@/components/PoweredBy";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { track } from "@/lib/metrics";

/** Customer join page: the counter QR code points here. First name only, one button. */

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const b = await getBusinessBySlug((await params).slug);
  return { title: b ? `Join ${b.name} rewards` : "Not found" };
}

export default async function JoinPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  await learnAppUrl();
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();

  // Already have a card here on this phone? Go straight to it (no duplicate cards).
  const existing = (await cookies()).get(`imor_card_${b.id}`)?.value;
  if (existing && (await getCard(existing))) redirect(`/c/${existing}`);

  const status = await joinStatus(b);
  track("join_page_view", b.id);

  async function join(formData: FormData) {
    "use server";
    const name = String(formData.get("first_name") ?? "").trim();
    const biz = await getBusinessBySlug(slug);
    if (!biz || !name) redirect(`/${slug}`);
    const st = await joinStatus(biz);
    if (!st.ok) redirect(`/${slug}`);
    const card = await createCard(biz, name);
    (await cookies()).set(`imor_card_${biz.id}`, card.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 400,
      path: "/",
    });
    redirect(`/c/${card.id}?new=1`);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-10 pt-10">
      <div className="flex justify-center">
        <LoyaltyCard look={b} stamps={Math.min(b.welcome_stamps, b.stamps_required)} />
      </div>

      <h1 className="mt-10 text-center font-display text-3xl font-semibold leading-tight">
        Get your {b.name} card
      </h1>
      <p className="mt-2 text-center text-lg text-ink-soft">
        {b.mode === "stamps" ? `${b.stamps_required} visits = ${b.reward_text.toLowerCase()}` : `${b.reward_text} at ${b.points_required} points`}
      </p>

      {status.ok ? (
        <form action={join} className="mt-8 flex flex-col gap-4">
          <label htmlFor="first_name" className="sr-only">
            Your first name
          </label>
          <input
            id="first_name"
            name="first_name"
            required
            maxLength={30}
            autoComplete="given-name"
            autoCapitalize="words"
            placeholder="Your first name"
            className="field text-center text-xl"
          />
          <button className="btn-primary w-full py-5 text-xl">Get my card</button>
          <p className="text-center text-sm text-ink-soft">No app. No password. Free.</p>
        </form>
      ) : (
        <div className="panel mt-8 text-center text-lg">
          New cards are paused at the moment. Please ask at the counter.
        </div>
      )}

      <a href={`/recover/${b.slug}`} className="mt-auto pt-10 text-center text-sm text-ink-soft underline-offset-4 hover:underline">
        Already have a card on another phone?
      </a>
      <PoweredBy className="mt-6" />
      <Link href="/privacy" className="mt-2 text-center text-xs text-ink-soft underline-offset-4 hover:underline">Privacy</Link>
    </main>
  );
}
