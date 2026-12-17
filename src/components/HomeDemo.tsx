"use client";

import { useState } from "react";
import { LoyaltyCard } from "./LoyaltyCard";
import { THEMES } from "@/lib/presets";

const SHOPS = [
  { name: "Larks Café", reward_text: "Free coffee", stamps_required: 10, theme: "espresso" },
  { name: "Fade Lab", reward_text: "Free haircut", stamps_required: 8, theme: "midnight" },
  { name: "Polished", reward_text: "£10 off", stamps_required: 6, theme: "blush" },
] as const;

/** Try-it-yourself demo for shop owners: tap to stamp, see the reward unlock. */
export function HomeDemo() {
  const [shopIdx, setShopIdx] = useState(0);
  const [stamps, setStamps] = useState(6);
  const [rewards, setRewards] = useState(0);
  const shop = SHOPS[shopIdx];
  const theme = THEMES.find((t) => t.id === shop.theme)!;

  const stamp = () => {
    const next = stamps + 1;
    if (next >= shop.stamps_required) {
      setStamps(0);
      setRewards((r) => r + 1);
    } else setStamps(next);
  };

  return (
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <div className="mx-auto w-full max-w-[340px] rounded-[44px] border-[10px] border-ink bg-cream p-4 pb-8 shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-ink/20" />
        <div className="mb-3 text-center text-xs font-medium uppercase tracking-[0.2em] text-ink-soft">Wallet</div>
        <LoyaltyCard
          look={{
            name: shop.name,
            logo_url: null,
            brand_color: theme.brand,
            accent_color: theme.accent,
            reward_text: shop.reward_text,
            mode: "stamps",
            stamps_required: shop.stamps_required,
            points_required: 100,
          }}
          firstName="Sam"
          stamps={stamps}
          rewards={rewards}
          size="sm"
        />
        <div className="mt-4 h-6 text-center text-sm font-medium text-good">{rewards > 0 ? "🎉 Reward ready!" : ""}</div>
      </div>

      <div>
        <div className="flex flex-wrap gap-2">
          {SHOPS.map((s, i) => (
            <button
              key={s.name}
              onClick={() => {
                setShopIdx(i);
                setStamps(Math.min(4, s.stamps_required - 2));
                setRewards(0);
              }}
              className={`rounded-full border-2 px-4 py-2 font-medium transition ${i === shopIdx ? "border-ink bg-ink text-cream" : "border-line bg-paper hover:border-ink/40"}`}
            >
              {s.name}
            </button>
          ))}
        </div>
        <p className="mt-6 text-lg text-ink-soft">
          This is what your customer sees. Tap the button like your staff would. The stamp lands on their phone instantly.
        </p>
        <button onClick={stamp} className="btn-violet mt-6 w-full py-5 text-xl sm:w-auto">
          📷 Scan &amp; stamp
        </button>
      </div>
    </div>
  );
}
