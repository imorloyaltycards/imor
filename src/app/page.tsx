import Link from "next/link";
import { LoyaltyCard } from "@/components/LoyaltyCard";

/** imor.co.uk marketing page (for shop owners). Kept short: what it is, how it works, price, start. */

const demo = (over: Partial<Parameters<typeof LoyaltyCard>[0]["look"]>) => ({
  name: "Larks Cafe",
  logo_url: null,
  brand_color: "#2B1D14",
  accent_color: "#E8B04B",
  reward_text: "Free coffee",
  mode: "stamps" as const,
  stamps_required: 10,
  points_required: 100,
  ...over,
});

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-3xl font-semibold">iMor</span>
        <div className="flex items-center gap-2">
          <Link href="/portal/login" className="rounded-xl px-4 py-2 font-medium text-ink-soft hover:bg-paper">
            Log in
          </Link>
          <Link href="/portal/login?new=1" className="btn-primary px-5 py-2.5 text-base">
            Start free
          </Link>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pb-20 pt-10 lg:grid-cols-2">
        <div>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] sm:text-6xl">
            Loyalty cards in your customers&apos; phone wallet.
          </h1>
          <p className="mt-6 max-w-lg text-xl text-ink-soft">
            No app. No paper. No forgotten cards. Customers scan your QR, type their name, and their card lives in Apple
            Wallet or Google Wallet.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/portal/login?new=1" className="btn-primary py-5 text-xl">
              Start free for 30 days
            </Link>
          </div>
          <p className="mt-4 text-ink-soft">Works with any till. Set up in a minute.</p>
        </div>
        <div className="relative mx-auto h-[460px] w-full max-w-[540px]">
          <div className="absolute left-0 top-0 w-[280px] -rotate-6 opacity-95">
            <LoyaltyCard look={demo({ name: "Fade Lab", brand_color: "#111827", accent_color: "#F5C451", reward_text: "Free haircut", stamps_required: 8 })} firstName="Jay" stamps={5} size="sm" />
          </div>
          <div className="absolute right-0 top-6 w-[280px] rotate-6 opacity-95">
            <LoyaltyCard look={demo({ name: "Polished", brand_color: "#F4D9D0", accent_color: "#8E3B46", reward_text: "£10 off", stamps_required: 6 })} firstName="Amira" stamps={4} size="sm" />
          </div>
          <div className="absolute bottom-0 left-1/2 w-[320px] -translate-x-1/2 drop-shadow-2xl">
            <LoyaltyCard look={demo({})} firstName="Sam" stamps={7} size="sm" />
          </div>
        </div>
      </section>

      <section className="bg-paper py-20">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 sm:grid-cols-3">
          {[
            ["📱", "Scan", "Customer scans the QR on your counter."],
            ["✍️", "Name", "They type their first name. That's it."],
            ["⭐", "Stamp", "Staff scan their phone. The stamp appears instantly."],
          ].map(([icon, t, d]) => (
            <div key={t} className="rounded-3xl border border-line p-8">
              <div className="text-4xl">{icon}</div>
              <div className="mt-4 font-display text-2xl font-semibold">{t}</div>
              <p className="mt-2 text-lg text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-20 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-4xl font-semibold">Can&apos;t be forgotten. Can&apos;t be shared. Can&apos;t be faked.</h2>
          <p className="mt-4 text-lg text-ink-soft">
            Paper cards get lost, swapped and stamped twice. iMor cards live in the phone, stamps are kept safely on our
            side, the code changes every 30 seconds on Android, and there&apos;s one stamp per day.
          </p>
        </div>
        <ul className="grid gap-3 text-lg">
          {[
            "Your logo and colours",
            "Staff stamp with one tap. Undo if they slip",
            "See your regulars and how often they come back",
            "Change the rules any time. Nobody loses a stamp",
            "UK hosted. Your customers, your data",
          ].map((x) => (
            <li key={x} className="flex items-start gap-3 rounded-2xl bg-paper px-5 py-4">
              <span className="text-good">✓</span>
              {x}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto border-t border-line px-6 py-8 text-center text-sm text-ink-soft">
        iMor · Made in Aldershot for local shops
      </footer>
    </div>
  );
}
