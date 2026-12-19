import Image from "next/image";
import Link from "next/link";
import { MIcon } from "@/components/MIcon";
import { HeroRotator } from "@/components/home/HeroRotator";
import { BusinessPicker } from "@/components/home/BusinessPicker";
import { MobileMenu } from "@/components/home/MobileMenu";
import { PLANS, PRICING } from "@/lib/pricing";

/*
 * Public homepage, built from the approved Stitch Batch 9 screens "public_homepage" (desktop, tablet, smartphone).
 * Desktop (lg and up) follows the desktop screen; below lg one compact layout follows the tablet (md) and
 * smartphone screens. Words and order as approved; links go to the real sign-up and sign-in.
 */

const SIGN_UP = "/portal/login?new=1";
const SIGN_IN = "/portal/login";
const SUPPORT = "mailto:imorcards@gmail.com";
const NAV: [string, string][] = [
  ["#how-it-works", "How it works"],
  ["#businesses", "Businesses"],
  ["#pricing", "Pricing"],
  ["#faqs", "FAQs"],
];
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple focus-visible:ring-offset-2";
const btnPrimary = `inline-flex min-h-[44px] items-center justify-center rounded-st bg-light-primary text-light-on-primary transition-colors duration-100 hover:bg-light-primary-hover ${focus}`;
const btnSecondary = `inline-flex min-h-[44px] items-center justify-center rounded-st border border-light-outline-variant bg-light-surface text-light-on-surface transition-colors duration-100 hover:border-light-primary hover:bg-light-surface-container ${focus}`;
const wrap = "mx-auto max-w-[1200px] px-s-lg lg:px-s-3xl";

const FAQS = [
  ["Do I need a till integration?", "No. iMor runs independently of your till or card machine. Staff simply scan the customer's card to record qualifying visits."],
  ["Do customers need an app?", "No app download is required. Customers scan your counter QR poster and save their card straight to Apple Wallet or Google Wallet where supported, or open it in their mobile browser."],
  ["Can my staff share one phone?", "Yes. You can authorise a shared counter phone or tablet with no personal PIN needed for everyday scanning, or give individual staff members their own sign-in."],
  ["Can I use points instead of stamps?", "Yes. Choose either Stamps or Points when you set up your card, and set how many points each qualifying purchase earns."],
  ["Can I customise my reward?", "Yes. You decide the exact reward, how many paid purchases are needed, and what counts as a qualifying purchase."],
];

const STEPS = [
  {
    icon: "qr_code_2",
    title: "1. Customer scans your QR poster",
    short: "1. Scan QR poster",
    text: "Display your printable A4 QR poster by the till. Customers scan with their camera and join in seconds with their first name and mobile number.",
    tablet: "Customers scan at your till and join in seconds.",
    phone: "Joins at the counter with their first name and mobile number.",
  },
  {
    icon: "wallet",
    title: "2. Saves card to phone wallet",
    short: "2. Save to wallet",
    phoneTitle: "2. Saves to phone wallet",
    text: "Customers save their branded card to Apple Wallet or Google Wallet where supported, or keep it open in their phone browser—no app to install.",
    tablet: "Apple Wallet, Google Wallet, or phone browser card.",
    phone: "Saves to Apple Wallet or Google Wallet where supported, or opens in their browser.",
  },
  {
    icon: "qr_code_scanner",
    title: "3. Staff scan & reward visits",
    short: "3. Staff scan",
    phoneTitle: "3. Staff scan & reward",
    text: "Staff scan using any phone or tablet—automatically or with one-tap Staff approval—and customers earn the reward you chose.",
    tablet: "Automatic or one-tap approval to award stamps or points.",
    phone: "Scan with any phone or shared counter tablet.",
  },
];

const WHY = [
  ["Bring customers back:", "Spot regulars who haven't visited in a while and send respectful reminders counted in your opening trading days."],
  ["No till integration:", "Works alongside any till or card machine without sharing sales totals or transaction amounts."],
  ["Shared counter devices or staff PINs:", "Let your team scan from one counter tablet or individual phones."],
  ["Controlled promotions:", "Clear qualifying purchase rules, cooldowns, and one-tap Staff approval where needed."],
];

function Logo({ className }: { className: string }) {
  return <Image src="/brand/imor-logo-transparent.png" alt="iMor Digital Loyalty Cards" width={1200} height={535} priority className={className} />;
}

/** Larks example card: 3 of 9 paid stamps, then the gift (desktop hero). */
function ExampleCard() {
  return (
    <div className="flex flex-col justify-between rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg shadow-sm sm:col-span-5">
      <div className="flex flex-col gap-s-md">
        <div className="flex items-center justify-between gap-s-sm">
          <span className="font-title text-title-md text-light-on-surface">Larks Café</span>
          <span className="font-label text-label-sm text-light-on-surface-variant">Example card</span>
        </div>
        <div className="flex flex-col gap-s-md rounded-st-md bg-deep-plum p-s-lg text-on-deep-plum">
          <div className="flex items-center justify-between gap-s-xs">
            <span className="font-label text-label-md text-on-deep-plum">Sam</span>
            <span className="font-label text-label-sm tabular-nums text-soft-lavender">3 of 9 stamps</span>
          </div>
          <div className="grid grid-cols-5 gap-s-sm" aria-hidden>
            {Array.from({ length: 10 }).map((_, i) =>
              i < 3 ? (
                <span key={i} className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-purple text-on-deep-plum">
                  <MIcon name="local_cafe" size={16} />
                </span>
              ) : i === 9 ? (
                <span key={i} className="flex h-7 w-7 items-center justify-center rounded-full bg-soft-lavender text-deep-plum">
                  <MIcon name="redeem" size={16} />
                </span>
              ) : (
                <span key={i} className="h-7 w-7 rounded-full border border-soft-lavender/40" />
              ),
            )}
          </div>
          <p className="font-body text-body-sm text-soft-lavender">Buy 9, get your 10th free · 6 to go</p>
        </div>
      </div>
      <div className="mt-s-md flex items-center justify-between gap-s-sm border-t border-light-outline-variant pt-s-md">
        <span className="font-label text-label-sm text-light-on-surface-variant">Apple &amp; Google Wallet</span>
        <Image src="/brand/imor-powered-by.png" alt="Powered by iMor" width={600} height={133} className="h-[22px] w-auto shrink-0" />
      </div>
    </div>
  );
}

function Faq({ q, a, open, compact }: { q: string; a: string; open?: boolean; compact?: boolean }) {
  return (
    <details className={`group ${compact ? "p-s-md md:p-s-lg" : "p-s-lg"}`} open={open}>
      <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between gap-s-md rounded-st-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple [&::-webkit-details-marker]:hidden">
        <span className="font-title text-title-md text-light-on-surface">{q}</span>
        <MIcon name="expand_more" size={20} className="text-light-on-surface-variant transition-transform duration-100 group-open:rotate-180" />
      </summary>
      <div className={compact ? "pt-s-sm" : "pt-s-md pr-s-2xl"}>
        <p className={`font-body text-pretty text-light-on-surface-variant ${compact ? "text-body-sm" : "text-body-md"}`}>{a}</p>
      </div>
    </details>
  );
}

export default function Home() {
  const [standard, premium] = PLANS;
  return (
    <div className="flex min-h-screen flex-col bg-light-background font-body text-light-on-background">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface">
        <div className={`${wrap} relative flex h-[60px] items-center justify-between gap-s-md md:h-[72px] lg:gap-s-2xl`}>
          <a href="#top" aria-label="iMor home" className="inline-flex shrink-0 items-center rounded-st-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple">
            <Logo className="h-[38px] w-auto md:h-[46px]" />
          </a>
          <nav aria-label="Primary navigation" className="hidden items-center gap-s-xl md:flex lg:gap-s-2xl">
            {NAV.map(([href, label]) => (
              <a key={href} href={href} className="rounded-st-sm font-label text-label-md text-light-on-surface-variant transition-colors duration-100 hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple lg:text-label-lg">
                {label}
              </a>
            ))}
          </nav>
          <div className="hidden shrink-0 items-center gap-s-sm md:flex lg:gap-s-md">
            <Link href={SIGN_IN} className={`inline-flex min-h-[44px] items-center justify-center rounded-st px-s-md py-s-sm text-light-primary transition-colors duration-100 hover:bg-light-surface-container lg:px-s-lg ${focus}`}>
              <span className="font-label text-label-lg">Sign in</span>
            </Link>
            <Link href={SIGN_UP} className={`${btnPrimary} px-s-xl py-s-sm`}>
              <span className="font-label text-label-lg">
                <span className="lg:hidden">Start free trial</span>
                <span className="hidden lg:inline">Start your free trial</span>
              </span>
            </Link>
          </div>
          <div className="md:hidden">
            <MobileMenu links={NAV} />
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* ===================== Desktop (lg and up) ===================== */}
        <div className="hidden lg:block">
          <section className={`${wrap} py-s-3xl`}>
            <div className="grid grid-cols-12 items-center gap-s-3xl">
              <div className="col-span-6 flex flex-col items-start gap-s-lg">
                <span role="status" className="inline-flex items-center gap-s-xs rounded-full border border-light-outline-variant bg-light-surface-container px-s-md py-s-xs text-light-on-primary-container">
                  <span className="font-label text-label-sm">Built for independent UK businesses</span>
                </span>
                <h1 className="text-balance font-headline text-display-lg text-light-on-surface">Turn customers into regulars.</h1>
                <p className="max-w-prose text-pretty font-body text-body-lg text-light-on-surface-variant">
                  Digital loyalty cards that bring customers back. Customers join at your counter in seconds and save their card to Apple Wallet or Google Wallet where supported—no app download or till integration needed.
                </p>
                <div className="flex flex-wrap items-center gap-s-md pt-s-xs">
                  <Link href={SIGN_UP} className={`${btnPrimary} px-s-xl py-s-md`}>
                    <span className="font-label text-label-lg">Start your free trial</span>
                  </Link>
                  <a href="#how-it-works" className={`${btnSecondary} px-s-xl py-s-md`}>
                    <span className="font-label text-label-lg">How it works</span>
                  </a>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">Works with stamps or points · No till integration · Ready in two minutes</p>
              </div>
              <div className="col-span-6 grid grid-cols-12 items-stretch gap-s-lg">
                <HeroRotator />
                <ExampleCard />
              </div>
            </div>
          </section>

          <section id="how-it-works" className="scroll-mt-[72px] border-y border-light-outline-variant bg-light-surface py-s-3xl">
            <div className={`${wrap} flex flex-col gap-s-2xl`}>
              <div className="flex max-w-2xl flex-col gap-s-xs">
                <h2 className="font-headline text-headline-lg text-light-on-surface">How it works at your counter</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">Three simple steps from first visit to regular customer.</p>
              </div>
              <div className="grid grid-cols-3 items-stretch gap-s-lg">
                {STEPS.map((s) => (
                  <article key={s.icon} className="flex h-full flex-col gap-s-md rounded-st-md border border-light-outline-variant bg-light-background p-s-xl">
                    <div className="flex items-center gap-s-md">
                      <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-st bg-light-surface-container text-light-primary">
                        <MIcon name={s.icon} size={22} />
                      </div>
                      <h3 className="font-title text-title-lg text-light-on-surface">{s.title}</h3>
                    </div>
                    <p className="text-pretty font-body text-body-md text-light-on-surface-variant">{s.text}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section id="businesses" className={`${wrap} scroll-mt-[72px] py-s-3xl`}>
            <BusinessPicker />
          </section>

          <section id="pricing" className="scroll-mt-[72px] border-y border-light-outline-variant bg-light-surface py-s-3xl">
            <div className={`${wrap} grid grid-cols-12 items-start gap-s-2xl`}>
              <div className="col-span-5 flex flex-col gap-s-lg">
                <h2 className="font-headline text-headline-lg text-light-on-surface">Why businesses choose iMor</h2>
                <ul className="flex flex-col gap-s-md">
                  {WHY.map(([b, t]) => (
                    <li key={b} className="flex items-center gap-s-sm">
                      <MIcon name="check_circle" size={20} className="text-light-primary" />
                      <span className="font-body text-body-md text-light-on-surface-variant">
                        <strong className="text-light-on-surface">{b}</strong> {t}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="font-body text-body-sm text-light-on-surface-variant">Prices and {PRICING.trialDays}-day trial terms remain subject to final confirmation.</p>
              </div>
              <div className="col-span-7 grid grid-cols-2 items-stretch gap-s-lg">
                {[standard, premium].map((p) => {
                  const prem = p.id === "premium";
                  return (
                    <article key={p.id} className={`flex h-full flex-col justify-between gap-s-lg rounded-st-md border p-s-2xl ${prem ? "border-light-primary bg-light-surface shadow-sm" : "border-light-outline-variant bg-light-background"}`}>
                      <div className="flex flex-col gap-s-md">
                        <div className="flex items-center justify-between gap-s-sm">
                          <h3 className="font-headline text-headline-sm text-light-on-surface">{p.name}</h3>
                          <span className={`font-label text-label-sm ${prem ? "text-light-primary" : "text-light-on-surface-variant"}`}>{p.tag}</span>
                        </div>
                        <div className="flex items-baseline gap-s-xs">
                          <span className="font-headline text-headline-lg tabular-nums text-light-on-surface">£{p.price}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">/ month</span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{p.blurb}</p>
                        <ul className="flex flex-col gap-s-sm border-t border-light-outline-variant pt-s-sm font-body text-body-sm text-light-on-surface-variant">
                          {p.features.map((f) => (
                            <li key={f}>• {f}</li>
                          ))}
                        </ul>
                      </div>
                      <footer>
                        <Link href={SIGN_UP} className={`${prem ? btnSecondary : btnPrimary} w-full px-s-xl py-s-md`}>
                          <span className="font-label text-label-lg">Start your free trial</span>
                        </Link>
                        <p className="mt-s-xs text-center font-body text-label-sm text-light-on-surface-variant">No long-term commitment. Cancel anytime.</p>
                      </footer>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>

          <section id="faqs" className={`${wrap} scroll-mt-[72px] py-s-3xl`}>
            <div className="grid grid-cols-12 items-start gap-s-2xl">
              <div className="col-span-4 flex flex-col gap-s-sm">
                <h2 className="font-headline text-headline-lg text-light-on-surface">Common questions</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Straight answers before you start your trial. Need help?{" "}
                  <a href={SUPPORT} className="text-light-primary hover:underline">Reach our UK support team</a> any time.
                </p>
              </div>
              <div className="col-span-8">
                <div className="divide-y divide-light-outline-variant rounded-st-md border border-light-outline-variant bg-light-surface">
                  {FAQS.map(([q, a], i) => (
                    <Faq key={q} q={q} a={a} open={i === 0} />
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ===================== Tablet (md) and smartphone ===================== */}
        <div className="lg:hidden">
          <section className="mx-auto max-w-[768px] px-s-lg py-s-xl md:px-s-2xl md:py-s-2xl">
            <div className="grid grid-cols-1 items-center gap-s-md md:grid-cols-12 md:gap-s-xl">
              <div className="flex flex-col items-start gap-s-md md:col-span-7">
                <span role="status" className="inline-flex items-center rounded-full border border-light-outline-variant bg-light-surface-container px-s-md py-s-xs text-light-on-primary-container">
                  <span className="font-label text-label-sm">Built for independent UK businesses</span>
                </span>
                <h1 className="text-balance font-headline text-display-lg-mobile text-light-on-surface md:text-display-lg">Turn customers into regulars.</h1>
                <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
                  <span className="md:hidden">Digital loyalty cards customers save to Apple Wallet or Google Wallet where supported—no app download or till integration needed.</span>
                  <span className="hidden md:inline">Digital loyalty cards customers save to Apple Wallet, Google Wallet, or their phone browser in seconds—no app download or till integration needed.</span>
                </p>
                <div className="flex w-full flex-col gap-s-sm pt-s-xs md:w-auto md:flex-row md:flex-wrap md:items-center">
                  <Link href={SIGN_UP} className={`${btnPrimary} w-full px-s-xl py-s-sm md:w-auto`}>
                    <span className="font-label text-label-lg">Start your free trial</span>
                  </Link>
                  <a href="#how-it-works-m" className={`${btnSecondary} w-full px-s-xl py-s-sm md:w-auto md:px-s-lg`}>
                    <span className="font-label text-label-lg">How it works</span>
                  </a>
                </div>
              </div>
              {/* Phone: compact example card */}
              <div className="mt-s-xs flex w-full flex-col gap-s-sm rounded-st-md border border-light-outline-variant bg-light-surface p-s-md md:hidden">
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-light-on-surface">Larks Café</span>
                  <span className="font-label text-label-sm text-light-on-surface-variant">Example card</span>
                </div>
                <div className="flex flex-col gap-s-sm rounded-st bg-deep-plum p-s-md text-on-deep-plum">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-on-deep-plum">Sam</span>
                    <span className="font-label text-label-sm tabular-nums text-soft-lavender">3 of 9 stamps · 6 to go</span>
                  </div>
                  <p className="font-body text-body-sm text-soft-lavender">Buy 9, get your 10th free</p>
                </div>
              </div>
              {/* Tablet: photo + example card */}
              <div className="hidden flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-md shadow-sm md:col-span-5 md:flex">
                <div className="relative aspect-[16/10] overflow-hidden rounded-st border border-light-outline-variant">
                  <Image src="/brand/stitch/cafe.jpg" alt="Independent UK café owner behind the counter" fill sizes="300px" className="object-cover" />
                </div>
                <div className="flex flex-col gap-s-sm rounded-st-md bg-deep-plum p-s-md text-on-deep-plum">
                  <div className="flex items-center justify-between gap-s-xs">
                    <span className="font-label text-label-md text-on-deep-plum">Larks Café</span>
                    <span className="font-label text-label-sm tabular-nums text-soft-lavender">3 of 9 stamps</span>
                  </div>
                  <p className="font-body text-body-sm text-soft-lavender">Buy 9, get your 10th free · 6 to go</p>
                </div>
              </div>
            </div>
          </section>

          <section id="how-it-works-m" className="scroll-mt-[72px] md:border-y md:border-light-outline-variant md:bg-light-surface md:py-s-2xl">
            <div className="mx-auto flex max-w-[768px] flex-col gap-s-md px-s-lg md:gap-s-lg md:px-s-2xl">
              <h2 className="font-headline text-headline-sm text-light-on-surface md:text-headline-md">How it works at your counter</h2>
              <div className="flex flex-col gap-s-sm md:grid md:grid-cols-3 md:items-stretch md:gap-s-md">
                {STEPS.map((s) => (
                  <article key={s.icon} className="flex items-start gap-s-md rounded-st-md border border-light-outline-variant bg-light-surface p-s-lg md:h-full md:flex-col md:gap-s-sm md:bg-light-background">
                    <MIcon name={s.icon} size={22} className="mt-s-xs text-light-primary md:mt-0" />
                    <div className="flex flex-col md:gap-s-sm">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        <span className="md:hidden">{s.phoneTitle ?? s.title}</span>
                        <span className="hidden md:inline">{s.short}</span>
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        <span className="md:hidden">{s.phone}</span>
                        <span className="hidden md:inline">{s.tablet}</span>
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section id="businesses-m" className="mx-auto flex max-w-[768px] scroll-mt-[72px] flex-col gap-s-2xl px-s-lg py-s-2xl md:gap-s-xl md:px-s-2xl">
            <CompactBusinesses />

            <div id="pricing-m" className="flex scroll-mt-[72px] flex-col gap-s-md">
              <div className="flex flex-col gap-s-xs md:hidden">
                <h2 className="font-headline text-headline-sm text-light-on-surface">Simple pricing</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">Prices and {PRICING.trialDays}-day trial terms remain subject to final confirmation.</p>
              </div>
              <div className="flex flex-col gap-s-md md:grid md:grid-cols-2 md:items-stretch md:gap-s-lg">
                {[standard, premium].map((p) => {
                  const prem = p.id === "premium";
                  return (
                    <article key={p.id} className={`flex flex-col gap-s-md rounded-st-md border bg-light-surface p-s-lg md:h-full md:justify-between md:p-s-xl ${prem ? "border-light-primary" : "border-light-outline-variant"}`}>
                      <div className="flex flex-col gap-s-md md:gap-s-sm">
                        <div className="flex items-center justify-between">
                          <h3 className="font-title text-title-lg text-light-on-surface md:font-headline md:text-headline-sm">{p.name}</h3>
                          <span className={`font-label text-label-sm md:hidden ${prem ? "text-light-primary" : "text-light-on-surface-variant"}`}>{p.tag}</span>
                          <span className={`hidden rounded-full px-s-sm py-s-xs font-label text-label-sm md:inline ${prem ? "bg-light-primary/10 text-light-primary" : "bg-light-surface-container text-light-on-primary-container"}`}>
                            {PRICING.trialDays}-day trial
                          </span>
                        </div>
                        <p className="font-headline text-headline-md tabular-nums text-light-on-surface">
                          £{p.price} <span className="font-body text-body-sm text-light-on-surface-variant">/ month</span>
                        </p>
                        <ul className="flex flex-col gap-s-xs font-body text-body-sm text-light-on-surface-variant md:hidden">
                          {p.features.map((f) => (
                            <li key={f}>• {f}</li>
                          ))}
                        </ul>
                        <p className="hidden font-body text-body-sm text-light-on-surface-variant md:block">
                          {prem
                            ? "Everything in Standard, plus personal & surprise rewards, birthday treats, double stamps, and monthly reports."
                            : "Stamps or points, wallet cards, staff & shared devices, staff activity & fraud alerts, We miss you reminders."}
                        </p>
                      </div>
                      <div className="flex flex-col gap-s-xs">
                        <Link href={SIGN_UP} className={`${prem ? btnSecondary : btnPrimary} w-full px-s-lg py-s-sm`}>
                          <span className="font-label text-label-lg">
                            {prem ? (
                              <>
                                <span className="md:hidden">Start your free trial</span>
                                <span className="hidden md:inline">Compare plans</span>
                              </>
                            ) : (
                              "Start your free trial"
                            )}
                          </span>
                        </Link>
                        <p className="text-center font-body text-label-sm text-light-on-surface-variant">No long-term commitment. Cancel anytime.</p>
                      </div>
                    </article>
                  );
                })}
              </div>
              <p className="hidden font-body text-body-sm text-light-on-surface-variant md:block">Prices and {PRICING.trialDays}-day trial terms are subject to final confirmation.</p>
            </div>

            <div id="faqs-m" className="flex scroll-mt-[72px] flex-col gap-s-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface md:hidden">Common questions</h2>
              <div className="divide-y divide-light-outline-variant rounded-st-md border border-light-outline-variant bg-light-surface">
                {FAQS.map(([q, a], i) => (
                  <Faq key={q} q={q} a={a} open={i === 0} compact />
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-light-outline-variant bg-light-surface py-s-lg lg:py-s-2xl">
        <div className={`${wrap} flex flex-col items-start justify-between gap-s-sm md:flex-row md:items-center md:gap-s-md md:px-s-2xl lg:gap-s-2xl lg:px-s-3xl`}>
          <div className="flex items-center gap-s-lg">
            <Logo className="hidden h-[38px] w-auto lg:block" />
            <span className="font-body text-body-sm text-light-on-surface-variant">imor.co.uk · Digital loyalty for UK businesses</span>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-s-lg lg:gap-s-xl">
            <a href={SUPPORT} className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary lg:text-label-md">
              <span className="lg:hidden">Contact</span>
              <span className="hidden lg:inline">Contact &amp; support</span>
            </a>
            <Link href="/privacy" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary lg:text-label-md">Privacy</Link>
            <Link href="/terms" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary lg:text-label-md">Terms</Link>
            <Link href={SIGN_IN} className="font-label text-label-sm text-light-primary hover:underline lg:text-label-md">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** Phone: photo + 6 chips (barber selected). Tablet: 8 chips, no photo. Same choices as the desktop picker. */
function CompactBusinesses() {
  const phone = ["Café", "Barber", "Nail bar", "Restaurant", "Car wash", "Dry cleaner"];
  const tablet = ["Café", "Car wash", "Nail bar", "Dry cleaner", "Restaurant", "Barber", "Beauty", "Retail"];
  const chip = (on: boolean) =>
    `rounded-st border px-s-md py-s-sm text-center font-label text-label-md ${on ? "border-light-primary bg-light-surface-container text-light-on-primary-container" : "border-light-outline-variant bg-light-surface text-light-on-surface"}`;
  return (
    <div className="flex flex-col gap-s-md md:gap-s-sm">
      <h2 className="font-headline text-headline-sm text-light-on-surface md:text-headline-md">
        <span className="md:hidden">Made for UK businesses</span>
        <span className="hidden md:inline">Built for UK high-street businesses</span>
      </h2>
      <div className="relative aspect-[16/10] overflow-hidden rounded-st-md border border-light-outline-variant bg-light-surface md:hidden">
        <Image src="/brand/stitch/barber.jpg" alt="Independent UK barber shop owner" fill sizes="100vw" className="object-cover" />
      </div>
      <div className="grid grid-cols-2 gap-s-sm md:hidden">
        {phone.map((x) => (
          <span key={x} className={chip(x === "Barber")}>{x}</span>
        ))}
      </div>
      <div className="hidden grid-cols-4 gap-s-sm md:grid">
        {tablet.map((x) => (
          <span key={x} className={chip(x === "Café")}>{x}</span>
        ))}
      </div>
    </div>
  );
}
