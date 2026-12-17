/**
 * The card itself, as customers see it on the web and in the owner's live preview.
 * Kept free of server code so the portal can render it live while the owner edits.
 */

export type CardLook = {
  name: string;
  logo_url: string | null;
  brand_color: string;
  accent_color: string;
  reward_text: string;
  mode: "stamps" | "points";
  stamps_required: number;
  points_required: number;
};

export function textOn(hex: string) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? "#1a1a1a" : "#ffffff";
}

export function LoyaltyCard({
  look,
  firstName,
  stamps = 0,
  points = 0,
  rewards = 0,
  size = "md",
}: {
  look: CardLook;
  firstName?: string;
  stamps?: number;
  points?: number;
  rewards?: number;
  size?: "sm" | "md";
}) {
  const fg = textOn(look.brand_color);
  const total = look.stamps_required;
  const cols = total <= 5 ? total : total <= 12 ? Math.ceil(total / 2) : Math.ceil(total / 3);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[28px] shadow-[0_30px_60px_-20px_rgba(43,29,20,0.55)] ${size === "sm" ? "max-w-[300px] p-5" : "max-w-[380px] p-6"}`}
      style={{ background: look.brand_color, color: fg }}
    >
      {/* soft sheen so flat colours still feel premium */}
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{ background: "radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,0.18), transparent 55%)" }}
      />
      <div className="relative flex items-center gap-3">
        {look.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={look.logo_url} alt="" className="h-11 w-11 rounded-xl bg-white/90 object-contain p-1" />
        ) : (
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl font-display text-xl font-semibold"
            style={{ background: look.accent_color, color: textOn(look.accent_color) }}
          >
            {look.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-xl font-semibold leading-tight">{look.name}</div>
          <div className="text-xs uppercase tracking-[0.18em] opacity-70">Loyalty card</div>
        </div>
        {rewards > 0 && (
          <div
            className="rounded-full px-3 py-1 text-xs font-bold"
            style={{ background: look.accent_color, color: textOn(look.accent_color) }}
          >
            {rewards} ready
          </div>
        )}
      </div>

      <div className="relative mt-6">
        {look.mode === "stamps" ? (
          <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: total }).map((_, i) => {
              const filled = i < stamps;
              const last = i === total - 1;
              return (
                <div
                  key={i}
                  className="flex aspect-square items-center justify-center rounded-full border-2 text-sm font-bold transition"
                  style={{
                    borderColor: filled ? look.accent_color : `${fg}40`,
                    background: filled ? look.accent_color : "transparent",
                    color: filled ? textOn(look.accent_color) : `${fg}80`,
                  }}
                >
                  {filled ? "✓" : last ? "★" : ""}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            <div className="font-display text-5xl font-semibold">{points}</div>
            <div className="mt-3 h-3 overflow-hidden rounded-full" style={{ background: `${fg}25` }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min(100, (points / look.points_required) * 100)}%`, background: look.accent_color }}
              />
            </div>
            <div className="mt-1 text-sm opacity-70">of {look.points_required} points</div>
          </div>
        )}
      </div>

      <div className="relative mt-6 flex items-end justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] opacity-60">Reward</div>
          <div className="font-medium">{look.reward_text}</div>
        </div>
        {firstName && (
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-[0.18em] opacity-60">Name</div>
            <div className="font-medium">{firstName}</div>
          </div>
        )}
      </div>
    </div>
  );
}
