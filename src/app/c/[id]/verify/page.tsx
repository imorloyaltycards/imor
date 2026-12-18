import Link from "next/link";
import { notFound } from "next/navigation";
import { getBusiness, getCard } from "@/lib/store";
import { maskedMobile } from "@/lib/phone";
import { phoneVerification } from "@/lib/platform";
import { checkPhoneCodeAction, sendPhoneCodeAction } from "../actions";

export const metadata = { title: "Verify your mobile", robots: { index: false } };

/** "Let's keep your rewards safe": verify the mobile on this card with a one-time code. */
export default async function VerifyPage({ params, searchParams }: PageProps<"/c/[id]/verify">) {
  const { id } = await params;
  const sp = await searchParams;
  const card = await getCard(id);
  if (!card) notFound();
  const b = (await getBusiness(card.business_id))!;
  const v = await phoneVerification();
  const by = v.channel === "whatsapp" ? "WhatsApp" : "text";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-12 pt-10 text-center">
      <div className="text-5xl" aria-hidden>
        🛡️
      </div>
      <h1 className="mt-4 font-display text-3xl font-semibold">Let&apos;s keep your rewards safe</h1>
      {card.phone_verified ? (
        <p className="mt-4 text-lg">✓ Your number is verified.</p>
      ) : !v.enabled || !card.phone ? (
        <p className="mt-4 text-lg text-ink-soft">Nothing to do right now.</p>
      ) : (
        <>
          <p className="mt-3 text-lg">
            Hi {card.first_name}! {sp.new ? `Welcome to ${b.name}.` : "We're making iMor more secure."} Verify your mobile number to protect your
            loyalty card and get your rewards back if you change phones.
          </p>
          <p className="mt-4 rounded-2xl bg-good/10 px-4 py-3 font-medium text-good">All your {b.mode === "points" ? "points" : "stamps"} and rewards are safe.</p>
          {!sp.sent ? (
            <form action={sendPhoneCodeAction.bind(null, card.id)} className="mt-6">
              <button className="btn-primary w-full py-5 text-xl">Send a code to {maskedMobile(card.phone)}</button>
              {sp.e === "send" && <p className="mt-2 text-bad">We couldn&apos;t send it just now. Please try again later.</p>}
            </form>
          ) : (
            <form action={checkPhoneCodeAction.bind(null, card.id)} className="mt-6 flex flex-col gap-3">
              <p className="text-ink-soft">We sent a 6-digit code by {by}.</p>
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="Code"
                className="field text-center text-2xl tracking-[0.4em]"
              />
              {sp.e === "code" && <p className="text-bad">That code didn&apos;t work. Check it and try again.</p>}
              <button className="btn-primary w-full py-5 text-xl">Verify my number</button>
            </form>
          )}
        </>
      )}
      <Link href={`/c/${card.id}`} className="mt-6 text-ink-soft underline underline-offset-4">
        {card.phone_verified || !v.enabled ? "Back to my card" : "Not now"}
      </Link>
    </main>
  );
}
