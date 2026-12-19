import { GiftIcon, StampIcon } from "@/components/StampIcon";
import { fontById, NAME_SIZES, SPACINGS, textOn, type NameStyle, type StampIconId } from "@/lib/design";
import { cardSummary, sampleProgress } from "@/lib/card-summary";

export type PreviewLook = {
  name: string;
  brand_color: string;
  accent_color: string;
  stamp_icon: string;
  mode: string;
  stamps_required: number;
  stamps_per_visit?: number | null;
  points_required: number;
  points_per_visit: number;
  reward_text: string;
  name_style?: NameStyle | null;
  logo_url?: string | null;
};

/**
 * The Stitch "Live card preview" card: business name, sample customer, stamp row
 * (paid stamps + gift slot), progress and a plain-English summary. Used on Home and in the card designer.
 * `wide` = tablet layout (one row of stamps, progress and summary side by side).
 */
export function CardPreview({ look, right, stampsRow = "responsive" }: { look: PreviewLook; right?: string; stampsRow?: "responsive" | "five" }) {
  const fg = textOn(look.brand_color);
  const points = look.mode === "points";
  const filled = points ? 0 : Math.min(3, look.stamps_required - 1);
  const pts = Math.round(look.points_required * 0.3);
  const ns = look.name_style;
  const font = ns ? fontById(ns.font) : null;
  const scale = ns ? (NAME_SIZES.find((s) => s.id === ns.size)?.scale ?? 1) : 1;
  const em = ns ? (SPACINGS.find((s) => s.id === ns.spacing)?.em ?? 0) : 0;
  const muted = `color-mix(in srgb, ${fg} 72%, transparent)`;
  // Keep the gift space inside the stamp grid: two even rows (one row on tablet), never a lone extra row.
  const total = look.stamps_required + 1;
  const c = total <= 6 ? total : Math.min(Math.ceil(total / 2), 8);
  const t = total <= 12 ? total : Math.min(Math.ceil(total / 2), 13);
  const cols =
    stampsRow === "five"
      ? "grid-cols-[repeat(var(--c),minmax(0,1fr))]"
      : "grid-cols-[repeat(var(--c),minmax(0,1fr))] sm:grid-cols-[repeat(var(--t),minmax(0,1fr))] lg:grid-cols-[repeat(var(--c),minmax(0,1fr))]";
  return (
    <div className="flex flex-col gap-s-lg rounded-st-lg p-s-lg sm:p-s-xl" style={{ background: look.brand_color, color: fg }}>
      <div className="flex items-center justify-between gap-s-sm">
        <span className="flex min-w-0 items-center gap-s-sm">
          {look.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={look.logo_url} alt="" className="h-[28px] w-auto max-w-[72px] shrink-0 rounded-st-sm object-contain" />
          )}
          <span
            className="truncate font-title text-title-lg"
            style={
              font
                ? { fontFamily: `"imor-${font.id}", var(--font-inter), sans-serif`, fontWeight: font.weight, fontSize: `${1.25 * scale}rem`, letterSpacing: `${em}em`, color: ns?.color ?? undefined }
                : undefined
            }
          >
            {look.name || "Your business"}
          </span>
        </span>
        <span className="shrink-0 font-label text-label-sm" style={{ color: muted }}>
          {right ?? "Sam"}
        </span>
      </div>
      {points ? (
        <div className="flex items-baseline justify-between gap-s-sm border-y py-s-md" style={{ borderColor: `color-mix(in srgb, ${fg} 20%, transparent)` }}>
          <div>
            <span className="font-display text-headline-lg tabular-nums">{pts}</span>
            <span className="font-body text-body-md" style={{ color: muted }}>
              {" "}
              / {look.points_required} points
            </span>
          </div>
          <span className="font-label text-label-sm tabular-nums" style={{ color: muted }}>
            {Math.max(0, look.points_required - pts)} to go
          </span>
        </div>
      ) : (
        <div className={`grid ${cols} justify-items-start gap-s-sm`} style={{ "--c": c, "--t": t } as React.CSSProperties}>
          {Array.from({ length: look.stamps_required + 1 }, (_, i) => {
            const gift = i === look.stamps_required;
            const done = i < filled;
            return (
              <span
                key={i}
                className="flex h-[32px] w-[32px] items-center justify-center rounded-full"
                style={gift || done ? { background: look.accent_color } : { border: `1px solid color-mix(in srgb, ${fg} 40%, transparent)` }}
              >
                {gift ? (
                  <GiftIcon color={textOn(look.accent_color)} size={18} />
                ) : done ? (
                  <StampIcon id={look.stamp_icon as StampIconId} color={textOn(look.accent_color)} cut={look.accent_color} size={18} />
                ) : null}
              </span>
            );
          })}
        </div>
      )}
      <div className={`flex flex-col gap-s-xs ${stampsRow === "responsive" ? "sm:flex-row sm:items-center sm:justify-between sm:gap-s-md lg:flex-col lg:items-start lg:gap-s-xs" : ""}`}>
        <p className="font-label text-label-md tabular-nums">{sampleProgress(look, filled, pts)}</p>
        <p className="font-body text-body-sm" style={{ color: muted }}>
          {cardSummary(look)}
        </p>
      </div>
    </div>
  );
}
