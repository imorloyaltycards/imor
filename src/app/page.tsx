import Link from "next/link";
import Image from "next/image";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { HomeDemo } from "@/components/HomeDemo";
import { Wordmark } from "@/components/Wordmark";
import { PRICING } from "@/lib/pricing";

/** imor.co.uk: the page shop owners see. What it is, try it, how it works, price, start. */

const look = (o: Partial<Parameters<typeof LoyaltyCard>[0]["look"]>) => ({
  name: "Larks Café",
  logo_url: null,
  brand_color: "#2B1D14",
  accent_color: "#E8B04B",
  reward_text: "Free coffee",
  mode: "stamps" as const,
  stamps_required: 10,
  points_required: 100,
  ...o,
});

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-cream/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3 sm:px-6 sm:py-4">
          <Wordmark className="text-[40px] sm:text-[52px]" />
          <nav className="flex items-center gap-1 sm:gap-2">
            <a href="#how" className="hidden rounded-xl px-3 py-2 font-medium text-ink-soft hover:bg-paper md:block">
              How it works
            </a>
            <a href="#pricing" className="hidden rounded-xl px-3 py-2 font-medium text-ink-soft hover:bg-paper md:block">
              Pricing
            </a>
            <Link href="/portal/login" className="whitespace-nowrap rounded-xl px-2 py-2 font-medium text-ink-soft hover:bg-paper sm:px-3">
              Log in
            </Link>
            <Link href="/portal/login?new=1" className="btn-primary whitespace-nowrap px-4 py-2.5 text-base sm:px-5">
              Start free
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pb-24 pt-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="inline-flex items-center gap-2 rounded-2xl bg-paper px-4 py-1.5 text-sm font-medium text-ink-soft shadow-sm">
            <span className="h-2 w-2 shrink-0 rounded-full bg-violet" /> <span>Cafés · Restaurants · Barbers · Nail bars · Massage · Dry cleaners · any shop with regulars</span>
          </div>
          <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.04] sm:text-6xl">
            Loyalty cards in your customers&apos; phone wallet.
          </h1>
          <p className="mt-6 max-w-lg text-xl text-ink-soft">
            No app needed. No paper to lose. Customers scan your QR, type their first name, and their card lives in
            Apple Wallet or Google Wallet.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Link href="/portal/login?new=1" className="btn-primary py-5 text-xl">
              Start free for {PRICING.trialDays} days
            </Link>
            <a href="#demo" className="font-medium underline underline-offset-4">
              Try the demo ↓
            </a>
          </div>
          <p className="mt-4 text-ink-soft">No card details. Set up in a minute. Works with any till.</p>
        </div>

        <div className="relative mx-auto h-[440px] w-full max-w-[460px]">
          <div className="absolute left-0 top-2 w-[270px] -rotate-[8deg]">
            <LoyaltyCard look={look({ name: "Fade Lab", brand_color: "#111827", accent_color: "#F5C451", reward_text: "Free haircut", stamps_required: 8 })} firstName="Jay" stamps={5} size="sm" />
          </div>
          <div className="absolute right-0 top-10 w-[270px] rotate-[7deg]">
            <LoyaltyCard look={look({ name: "Polished", brand_color: "#F4D9D0", accent_color: "#8E3B46", reward_text: "£10 off", stamps_required: 6 })} firstName="Amira" stamps={4} size="sm" />
          </div>
          <div className="absolute bottom-0 left-1/2 w-[310px] -translate-x-1/2">
            <LoyaltyCard look={look({})} firstName="Sam" stamps={7} size="sm" />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 bg-paper py-24">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-display text-4xl font-semibold">Three taps for your customer. One for your staff.</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {[
              ["1", "Scan", "Your customer scans the QR poster on your counter."],
              ["2", "Name", "They type their first name and tap Add to Wallet. Done."],
              ["3", "Stamp", "Staff scan their phone. The stamp appears instantly, and the reward unlocks by itself."],
            ].map(([n, t, d]) => (
              <div key={t} className="rounded-3xl border border-line bg-cream/50 p-8">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-violet font-display text-xl text-white">{n}</div>
                <div className="mt-5 font-display text-2xl font-semibold">{t}</div>
                <p className="mt-2 text-lg text-ink-soft">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Real shop */}
      <section className="mx-auto w-full max-w-6xl px-6 pt-16 sm:pt-24">
        <figure className="relative overflow-hidden rounded-[2rem] shadow-xl">
          <Image
            src="/brand/larks-counter.jpg"
            alt="A smiling barista serving customers at the Larks Café counter"
            width={1448}
            height={1086}
            sizes="(min-width: 1152px) 1104px, 100vw"
            className="aspect-[4/3] h-auto w-full object-cover sm:aspect-[16/9]"
          />
          <figcaption className="bg-ink px-6 py-6 text-white sm:absolute sm:inset-x-0 sm:bottom-0 sm:bg-transparent sm:bg-gradient-to-t sm:from-black/75 sm:via-black/35 sm:to-transparent sm:px-10 sm:pb-9 sm:pt-24">
            <div className="font-display text-2xl font-semibold sm:text-4xl">Made for real local shops.</div>
            <p className="mt-2 max-w-xl text-base text-white/85 sm:text-lg">Larks Café in Aldershot is our first iMor shop. Their regulars carry their card in their phone.</p>
          </figcaption>
        </figure>
      </section>

      {/* Demo */}
      <section id="demo" className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 py-24">
        <h2 className="mb-12 font-display text-4xl font-semibold">Try it</h2>
        <HomeDemo />
      </section>

      {/* Why */}
      <section className="bg-ink py-24 text-cream">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-4xl font-semibold">
              Can&apos;t be forgotten.
              <br />
              Can&apos;t be shared.
              <br />
              <span className="text-[#b6a5ff]">Can&apos;t be faked.</span>
            </h2>
            <p className="mt-6 text-lg text-cream/75">
              Paper cards get lost, swapped and double-stamped. An iMor card lives in the phone, stamps are kept safely
              on our side, Android cards show a code that changes every 30 seconds, and it&apos;s one stamp a day.
            </p>
          </div>
          <ul className="grid gap-3 text-lg">
            {[
              "Your logo, colours and reward",
              "Works alongside any till or card machine",
              "Change your rules any time. Nobody loses a stamp",
              "See your regulars and how often they come back",
              "UK hosted. Your customers stay your customers",
            ].map((x) => (
              <li key={x} className="flex items-start gap-3 rounded-2xl bg-cream/5 px-5 py-4">
                <span className="text-[#b6a5ff]">✓</span>
                {x}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 py-24">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="font-display text-4xl font-semibold">One simple price</h2>
          <p className="mt-3 text-lg text-ink-soft">Try everything free. Decide later.</p>
        </div>
        <div className="mx-auto mt-10 max-w-md rounded-[32px] border border-line bg-paper p-8 shadow-[0_30px_60px_-30px_rgba(43,29,20,0.35)]">
          <div className="inline-block rounded-full bg-violet/10 px-3 py-1 text-sm font-semibold text-violet">{PRICING.trialDays} days free</div>
          <div className="mt-5 flex items-end gap-1">
            <span className="font-display text-6xl font-semibold">
              {PRICING.currency}
              {PRICING.monthly}
            </span>
            <span className="mb-2 text-lg text-ink-soft">/month after</span>
          </div>
          <ul className="mt-6 space-y-3">
            {PRICING.includes.map((x) => (
              <li key={x} className="flex gap-3">
                <span className="text-violet">✓</span>
                {x}
              </li>
            ))}
          </ul>
          <Link href="/portal/login?new=1" className="btn-primary mt-8 w-full py-5 text-xl">
            Start free
          </Link>
          <p className="mt-3 text-center text-sm text-ink-soft">No card details needed to start.</p>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-4xl rounded-[36px] bg-violet/10 px-8 py-14 text-center">
          <h2 className="font-display text-4xl font-semibold">Your regulars deserve better than paper.</h2>
          <Link href="/portal/login?new=1" className="btn-primary mt-8 py-5 text-xl">
            Get started in a minute
          </Link>
        </div>
      </section>

      <footer className="mt-auto border-t border-line px-6 py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-sm text-ink-soft">
          <Wordmark className="text-[40px]" />
          <span>Made in Aldershot for local shops</span>
        </div>
      </footer>
    </div>
  );
}
