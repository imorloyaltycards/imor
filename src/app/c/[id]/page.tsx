import { termsLine } from "@/lib/qualify";
import { termsFor } from "@/lib/terms";
import { appUrl, learnAppUrl } from "@/lib/url";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { getBusiness, getCard } from "@/lib/store";
import { availableRewards, rewardLine, rewardSettings } from "@/lib/rewards";
import { visitsToGo } from "@/lib/loyalty";
import { appleConfigured, googleConfigured } from "@/lib/wallet";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { LiveQr } from "@/components/LiveQr";
import { PoweredBy } from "@/components/PoweredBy";
import { CodeForm } from "@/components/CodeForm";
import { addPhoneAction, messagesAction, protectAction, snoozeVerifyAction } from "./actions";
import { shouldPromptVerify } from "@/lib/phone-verify";
import Link from "next/link";
import { referralsOn, refCodeFor } from "@/lib/referral";
import { ShareInvite } from "./ShareInvite";
import { BirthdayForm } from "./BirthdayForm";
import { hasFeature } from "@/lib/plan";
import { MONTHS } from "@/lib/occasions";

const notYet = (d: string | Date | null) => d != null && new Date(d).getTime() > Date.now();
import { track } from "@/lib/metrics";

export const metadata: Metadata = { title: "My card", robots: { index: false } };

export default async function CardPage({ params, searchParams }: PageProps<"/c/[id]">) {
  const { id } = await params;
  await learnAppUrl();
  const sp = await searchParams;
  const card = await getCard(id);
  if (!card) notFound();
  const b = (await getBusiness(card.business_id))!;
  track("card_view", b.id, card.id);

  const ua = (await headers()).get("user-agent") ?? "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const showGoogle = !isIOS;
  const showApple = !isAndroid;
  const toGo = visitsToGo(card, b);
  const t = termsFor(b);
  const treats = await availableRewards(card.id);
  const inviteOn = referralsOn(b) && card.total_visits >= 1;
  const invite = inviteOn ? `${appUrl()}/${b.slug}?r=${await refCodeFor(card)}` : null;
  const ref = rewardSettings(b).referral;
  const promptVerify = await shouldPromptVerify(card);
  const bday = rewardSettings(b).birthday;
  const bdayOn = hasFeature(b, "birthday") && bday.enabled;
  // Ask after the card is in their Wallet (or right after joining), once, and only if the shop has a birthday treat.
  const askBirthday = bdayOn && !card.birthday_day && !card.birthday_prompt_done && (Boolean(card.wallet) || Boolean(sp.new));

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-6 pb-12 pt-8">
      {sp.new && (
        <div className="mb-6 w-full rounded-2xl bg-good/10 px-5 py-3 text-center text-lg font-medium text-good">
          Welcome, {card.first_name}! Your card is ready.
        </div>
      )}

      {sp.verified && (
        <div className="mb-6 w-full rounded-2xl bg-good/10 px-5 py-3 text-center text-lg font-medium text-good">✓ Your number is verified.</div>
      )}

      {promptVerify && (
        <section className="mb-6 w-full rounded-3xl border border-line bg-paper p-6 text-center">
          <div className="text-4xl" aria-hidden>
            🛡️
          </div>
          <h2 className="mt-2 font-display text-2xl font-semibold">Let&apos;s keep your rewards safe</h2>
          <p className="mt-2">
            Hi {card.first_name}! Verify your mobile number to protect your card and get your rewards back if you change phones.
          </p>
          <p className="mt-3 rounded-2xl bg-good/10 px-4 py-2 font-medium text-good">All your {t.units} and rewards are safe.</p>
          <Link href={`/c/${card.id}/verify`} className="btn-primary mt-4 w-full py-4 text-lg">
            Verify my number
          </Link>
          <form action={snoozeVerifyAction.bind(null, card.id)}>
            <button className="mt-3 text-ink-soft underline underline-offset-4">Remind me later</button>
          </form>
        </section>
      )}

      {askBirthday && card.wallet && (
        <div className="mb-6 w-full">
          <BirthdayForm cardId={card.id} firstName={card.first_name} shop={b.name} reward={bday.reward} prompt />
        </div>
      )}
      {sp.bday && <div className="mb-6 w-full rounded-2xl bg-good/10 px-5 py-3 text-center text-lg font-medium text-good">🎂 Thanks! We&apos;ll remember.</div>}
      {sp.e === "bday" && <div className="mb-6 w-full rounded-2xl bg-bad/10 px-5 py-3 text-center text-bad">That date doesn&apos;t look right. Please try again.</div>}

      {sp.emails === "off" && (
        <div className="mb-6 w-full rounded-2xl bg-soft px-5 py-3 text-center">Done. No more offer emails from {b.name}.</div>
      )}

      {card.message && !treats.some((t) => t.message === card.message) && (
        <div className="mb-6 w-full rounded-2xl bg-soft px-5 py-4 text-center text-lg">{card.message}</div>
      )}

      {treats.length > 0 && (
        <div className="mb-6 flex w-full flex-col gap-3">
          {treats.map((t) => (
            t.source === "second_visit" ? (
              <div key={t.id} className="rounded-3xl border border-line bg-paper px-5 py-5 text-center">
                <div className="text-4xl" aria-hidden>
                  👋
                </div>
                <div className="mt-1 font-display text-2xl font-semibold">It was lovely meeting you!</div>
                {t.message && <p className="mt-1 text-lg">{t.message.replace(/^It was lovely meeting you! /, "")}</p>}
                <p className="mt-3 rounded-2xl bg-good/10 px-4 py-2 font-medium text-good">
                  {notYet(t.usable_from)
                    ? `Your welcome-back treat is ready from tomorrow.`
                    : "Your welcome-back treat is ready."}
                </p>
                <p className="mt-2 text-sm text-ink-soft">{rewardLine(t).replace(`${t.title} · `, "Use ")} · Show your card at the counter</p>
              </div>
            ) : (
            <div key={t.id} className="rounded-2xl border-2 border-violet/30 bg-soft px-5 py-4 text-center">
              <div className="text-xl font-semibold text-violet">🎁 {t.title}</div>
              {t.message && <p className="mt-1">{t.message}</p>}
              <p className="mt-1 text-sm text-ink-soft">
                {t.expires_at ? rewardLine(t).replace(`${t.title} · `, "Use ") + " · " : ""}Show your card at the counter
              </p>
            </div>
            )
          ))}
        </div>
      )}

      <LoyaltyCard
        look={b}
        firstName={card.first_name}
        stamps={card.stamps}
        points={card.points}
        rewards={card.rewards_available}
      />

      <p className="mt-6 text-center text-lg">
        {card.rewards_available > 0 ? (
          <span className="font-semibold">🎉 You have a reward! Show this at the counter.</span>
        ) : (
          <>
            <span className="font-semibold">{toGo}</span> more {toGo === 1 ? "visit" : "visits"} to {b.reward_text.toLowerCase()}
          </>
        )}
      </p>
      {termsLine(b) && <p className="mt-1 text-center text-sm text-ink-soft">{termsLine(b)}</p>}

      {/* Step 1: put it in the phone wallet. Always offered: we can't tell whether an
          earlier attempt actually finished, and re-adding the same card is harmless. */}
      {(
        <div className="mt-8 flex w-full flex-col gap-3">
          {showApple &&
            (appleConfigured() ? (
              <a href={`/c/${card.id}/apple`} className={card.wallet ? "btn-ghost w-full" : "btn-primary w-full py-5"}>
                <AppleIcon /> Add to Apple Wallet
              </a>
            ) : isIOS ? (
              <div className="panel text-center text-ink-soft">
                Apple Wallet is coming very soon. For now, show this page at the counter. Tip: tap Share, then
                &ldquo;Add to Home Screen&rdquo;.
              </div>
            ) : null)}
          {showGoogle && googleConfigured() && (
            <a href={`/c/${card.id}/google`} className={card.wallet ? "btn-ghost w-full" : "btn-primary w-full py-5"}>
              <GoogleWalletIcon /> Add to Google Wallet
            </a>
          )}
        </div>
      )}

      {/* Just joined: ask for the birthday after the Add to Wallet buttons, so it never gets in the way. */}
      {askBirthday && !card.wallet && (
        <div className="mt-8 w-full">
          <BirthdayForm cardId={card.id} firstName={card.first_name} shop={b.name} reward={bday.reward} prompt />
        </div>
      )}

      {/* The code staff scan */}
      <div className="mt-10">
        <LiveQr cardId={card.id} rotating={card.wallet === "google"} />
        <p className="mt-2 text-center text-sm text-ink-soft">Show this at the counter to {t.earnVerb}</p>
      </div>

      {/* Step 2 (after a visit or two): protect your stamps */}
      {card.total_visits >= 1 && !card.email_verified && (
        <section className="panel mt-10 w-full">
          <h2 className="font-display text-xl font-semibold">Protect your {t.units}</h2>
          <p className="mb-4 mt-1 text-ink-soft">
            Add your email so you never lose your {t.units} if you lose or change your phone. We won&apos;t send you
            spam.
          </p>
          <CodeForm
            action={protectAction.bind(null, card.id)}
            doneText={`Your ${t.units} are protected.`}
            cta={`Protect my ${t.units}`}
            consentLabel={`Happy to get the odd offer from ${b.name} by email (optional)`}
          />
        </section>
      )}

      {bdayOn && card.birthday_day && card.birthday_month ? (
        <p className="mt-10 text-center text-ink-soft">
          🎂 Your birthday: {card.birthday_day} {MONTHS[card.birthday_month - 1]}. Need to change it? Ask at the counter.
        </p>
      ) : bdayOn && !askBirthday ? (
        <div className="mt-10 w-full">
          <BirthdayForm cardId={card.id} firstName={card.first_name} shop={b.name} reward={bday.reward} prompt={false} />
        </div>
      ) : null}

      {!card.phone && (
        <section className="panel mt-10 w-full">
          <h2 className="font-display text-xl font-semibold">Add your mobile</h2>
          <p className="mb-4 mt-1 text-ink-soft">So your card is yours, and you can get it back if you change phones.</p>
          <form action={addPhoneAction.bind(null, card.id)} className="flex flex-col gap-3">
            <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder="07700 900123" className="field text-center text-xl" />
            {sp.e === "phone" && <p className="text-center text-bad">Please enter a UK mobile number, like 07700 900123.</p>}
            <button className="btn-primary py-4 text-lg">Save my number</button>
          </form>
        </section>
      )}

      {invite && (
        <section className="panel mt-10 w-full text-center">
          <h2 className="font-display text-xl font-semibold">Invite a friend 💜</h2>
          <p className="mt-1 text-ink-soft">
            When a friend gets their card with your link and visits {ref.visitsRequired} time{ref.visitsRequired === 1 ? "" : "s"} (on different days),{" "}
            {ref.whoGets === "both" ? "you both get" : "you get"} a {ref.reward.toLowerCase()}.
          </p>
          <ShareInvite url={invite} text={`Get a ${b.name} loyalty card with my link`} />
        </section>
      )}

      <form action={messagesAction.bind(null, card.id, !card.messages_opt_out)} className="mt-10">
        <button className="text-sm text-ink-soft underline underline-offset-4">
          {card.messages_opt_out ? `Messages from ${b.name} are off. Turn back on` : `Stop messages from ${b.name}`}
        </button>
      </form>

      <footer className="mt-auto pt-12">
        <PoweredBy />
      </footer>
    </main>
  );
}

function AppleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.45-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-2.99-.79-1.54.02-2.96.9-3.75 2.27-1.6 2.78-.41 6.89 1.15 9.14.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.76-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.38-.91-2.4-3.67zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.1 1.76-.96 2.8 1.01.08 2.05-.52 2.68-1.28z" />
    </svg>
  );
}

function GoogleWalletIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="3" fill="#4285F4" />
      <rect x="3" y="8" width="18" height="3" fill="#34A853" />
      <rect x="3" y="11" width="18" height="3" fill="#FBBC04" />
      <rect x="3" y="14" width="18" height="2" fill="#EA4335" />
    </svg>
  );
}
