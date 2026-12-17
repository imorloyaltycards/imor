"use client";

import { useState } from "react";

/**
 * Homepage "Try it yourself" demo (ChatGPT design, Dec 2026).
 * Purely illustrative: nothing is saved and no real card is touched.
 */
const KINDS = {
  cafe: { label: "Café", shop: "Larks Café", reward: "Free coffee on your 10th visit", goal: 10, color: "#543623" },
  barber: { label: "Barber", shop: "The Barber Studio", reward: "Free haircut after 8 visits", goal: 8, color: "#222a36" },
  beauty: { label: "Beauty", shop: "Polished Beauty", reward: "£10 off after 6 visits", goal: 6, color: "#823b61" },
  restaurant: { label: "Restaurant", shop: "The Local Kitchen", reward: "Free dessert after 5 visits", goal: 5, color: "#235447" },
} as const;
type Kind = keyof typeof KINDS;

const primary =
  "inline-flex items-center justify-center rounded-xl bg-[#6826d4] px-5 py-3.5 font-bold text-white shadow-lg transition hover:bg-[#5420ad] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6826d4]";
const secondary =
  "inline-flex items-center justify-center rounded-xl border border-[#e6e0eb] bg-white px-5 py-3.5 font-bold text-[#21152f] transition hover:border-[#6826d4] hover:text-[#6826d4]";

export function HomeDemo() {
  const [kind, setKind] = useState<Kind>("cafe");
  const [count, setCount] = useState(KINDS.cafe.goal - 2);
  const [redeemed, setRedeemed] = useState(false);
  const k = KINDS[kind];
  const ready = count >= k.goal;
  const left = k.goal - count;

  const pick = (next: Kind) => {
    setKind(next);
    setCount(Math.max(0, KINDS[next].goal - 2));
    setRedeemed(false);
  };
  const tap = () => {
    if (ready) {
      setCount(0);
      setRedeemed(true);
    } else {
      setCount(count + 1);
      setRedeemed(false);
    }
  };

  return (
    <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
      <div>
        <span className="mb-4 block text-sm font-extrabold tracking-[.12em] text-[#6826d4]">TRY IT YOURSELF</span>
        <h2 className="text-4xl font-extrabold leading-[1.04] tracking-[-0.055em] sm:text-5xl">Feel how easy loyalty can be.</h2>
        <p className="mt-4 text-lg text-[#625d6b]">Choose a business, add a stamp and see a reward appear. This is an interactive demonstration.</p>
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Choose a business">
          {(Object.keys(KINDS) as Kind[]).map((id) => (
            <button
              key={id}
              onClick={() => pick(id)}
              aria-pressed={id === kind}
              className={`rounded-full border px-4 py-2 font-semibold transition ${id === kind ? "border-[#6826d4] bg-[#6826d4] text-white" : "border-[#dcd3eb] bg-white text-[#21152f] hover:border-[#6826d4]"}`}
            >
              {KINDS[id].label}
            </button>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={tap} className={primary}>
            {ready ? "Redeem reward" : "Add a stamp"}
          </button>
          <button onClick={() => pick(kind)} className={secondary}>
            Reset
          </button>
        </div>
        <p className="mt-4 text-[#625d6b]" aria-live="polite">
          {redeemed
            ? "Reward redeemed. Your next card has started."
            : ready
              ? "Reward ready! Tap redeem to complete the demo."
              : `${left} more stamp${left === 1 ? "" : "s"} to your reward.`}
        </p>
      </div>

      <div className="mx-auto w-full max-w-[425px] rounded-[27px] bg-white p-5 shadow-[0_12px_50px_#4d278319]">
        <div
          className="rounded-2xl p-6 text-white shadow-[0_8px_18px_#0002] transition-colors"
          style={{ background: `linear-gradient(130deg, ${k.color}, color-mix(in srgb, ${k.color} 70%, #b58a63))` }}
        >
          <div className="flex items-center justify-between gap-2 font-bold">
            <span>{k.shop}</span>
            <small className="text-[10px] tracking-[.08em] opacity-80">LOYALTY CARD</small>
          </div>
          <h3 className="mb-4 mt-5 text-[26px] font-bold leading-tight">{k.reward}</h3>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: k.goal }, (_, i) => (
              <span
                key={i}
                className={`grid aspect-square place-items-center rounded-full text-xl leading-none ${i < count ? "bg-[#f4cd91] font-black text-[#573727]" : "border border-dashed border-white/50"}`}
              >
                {i < count ? "✓" : i === k.goal - 1 ? "🎁" : "·"}
              </span>
            ))}
          </div>
          <div className="mt-4 flex justify-between gap-2 text-sm">
            <span>
              {count} of {k.goal} stamps
            </span>
            <span>Member · Sam</span>
          </div>
        </div>
      </div>
    </div>
  );
}
