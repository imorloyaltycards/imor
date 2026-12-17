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
  const stampCols = total <= 5 ? total : 5;
  const rewardLine = look.mode === "stamps" ? look.reward_text : look.reward_text;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[20px] shadow-[0_18px_40px_-14px_rgba(33,21,47,0.45)] ${size === "sm" ? "max-w-[300px] p-5" : "max-w-[380px] p-6"}`}
      style={{ background: `linear-gradient(130deg, ${look.brand_color}, color-mix(in srgb, ${look.brand_color} 75%, #b58a63))`, color: fg }}
    >
      {/* soft sheen so flat colours still feel premium */}
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{ background: "radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,0.16), transparent 55%)" }}
      />
      <div className="relative flex items-center gap-3">
        {look.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={look.logo_url} alt="" className="h-10 w-10 rounded-xl bg-white/90 object-contain p-1" />
        ) : (
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-extrabold"
            style={{ background: look.accent_color, color: textOn(look.accent_color) }}
          >
            {look.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1 truncate font-bold leading-tight">{look.name}</div>
        {rewards > 0 ? (
          <div className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: look.accent_color, color: textOn(look.accent_color) }}>
            🎁 {rewards} ready
          </div>
        ) : (
          <div className="text-[10px] font-semibold tracking-[0.08em] opacity-80">LOYALTY CARD</div>
        )}
      </div>

      <div className={`relative font-bold leading-tight tracking-[-0.02em] ${size === "sm" ? "mb-3 mt-4 text-lg" : "mb-4 mt-5 text-[22px]"}`}>{rewardLine}</div>

      <div className="relative">
        {look.mode === "stamps" ? (
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${stampCols}, minmax(0, 1fr))` }}>
            {Array.from({ length: total }).map((_, i) => {
              const filled = i < stamps;
              return (
                <div
                  key={i}
                  className={`flex aspect-square items-center justify-center rounded-full leading-none transition ${size === "sm" ? "text-base" : "text-xl"} ${filled ? "font-black" : "border border-dashed"}`}
                  style={
                    filled
                      ? { background: look.accent_color, color: textOn(look.accent_color) }
                      : { borderColor: `${fg}70`, color: `${fg}90` }
                  }
                >
                  {filled ? "✓" : i === total - 1 ? "🎁" : "·"}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            <div className="text-5xl font-extrabold tracking-[-0.04em]">{points}</div>
            <div className="mt-3 h-3 overflow-hidden rounded-full" style={{ background: `${fg}25` }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min(100, (points / look.points_required) * 100)}%`, background: look.accent_color }}
              />
            </div>
          </div>
        )}
      </div>

      <div className={`relative flex justify-between gap-3 ${size === "sm" ? "mt-3 text-xs" : "mt-4 text-sm"}`}>
        <span>{look.mode === "stamps" ? `${Math.min(stamps, total)} of ${total} stamps` : `${points} of ${look.points_required} points`}</span>
        {firstName && <span className="truncate">Member · {firstName}</span>}
      </div>
    </div>
  );
}
