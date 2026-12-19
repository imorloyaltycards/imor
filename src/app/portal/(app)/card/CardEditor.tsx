"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { saveCard } from "../../actions";
import { FONTS, NAME_SIZES, SPACINGS, STAMP_ICONS, nameStyleOf, textOn, type NameStyle, type StampIconId } from "@/lib/design";
import { StampIcon } from "@/components/StampIcon";
import { MIcon } from "@/components/MIcon";
import { CardPreview } from "@/components/portal/CardPreview";
import { cardSummary } from "@/lib/card-summary";
import type { CardLook } from "@/components/LoyaltyCard";

type Init = CardLook & {
  points_per_visit: number;
  welcome_stamps: number;
  welcome_points: number;
  stamps_per_visit: number;
  approval_mode: "auto" | "staff";
  qualify_kind: "any" | "item" | "min_spend";
  qualify_item: string;
  qualify_min_pence: number | null;
};

/** Card colours from the approved Stitch designer; each comes with a stamp colour that reads well on it. */
const SWATCHES = [
  { label: "Deep plum", brand: "#2A1146", accent: "#6826D4" },
  { label: "iMor purple", brand: "#6826D4", accent: "#E9DDFF" },
  { label: "British racing green", brand: "#14532D", accent: "#E9D8A6" },
  { label: "Slate navy", brand: "#1E293B", accent: "#F5C451" },
];

/** The six icons the Stitch designer shows first (cup, scissors, spa, car, suit, star); "More" shows the rest. */
const MAIN_ICONS: readonly string[] = ["cup", "scissors", "lotus", "car", "suit", "star"];

/* Stitch form styles */
const box = "flex flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl";
const h2 = "font-title text-title-lg text-light-on-surface";
const label = "font-label text-label-md text-light-on-surface";
const input =
  "w-full min-h-[44px] rounded-st border border-light-outline bg-light-surface px-s-lg py-s-sm font-body text-body-lg text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20";
const select =
  "min-h-[44px] rounded-st border border-light-outline bg-light-surface px-s-md font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple";
const tile = (on: boolean) =>
  `flex flex-col gap-s-xs rounded-st-md border p-s-md text-left sm:p-s-lg ${focus} ${on ? "border-light-primary bg-light-surface-container" : "border-light-outline-variant bg-light-surface hover:border-light-primary"}`;
const pill = (on: boolean) =>
  `min-h-[44px] rounded-st border px-s-lg py-s-sm text-left font-label text-label-md sm:text-center ${focus} ${on ? "border-light-primary bg-light-surface-container text-light-on-primary-container" : "border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary"}`;

function Check() {
  return (
    <span aria-hidden className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-light-primary text-light-on-primary">
      <MIcon name="check" size={14} />
    </span>
  );
}

/** `heading`: on desktop the page title sits at the top of the form column, beside the preview (Stitch); smaller screens show it above the preview. */
export function CardEditor({ initial, welcome, heading }: { initial: Init; welcome: boolean; heading: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [logoPreview, setLogoPreview] = useState<string | null>(initial.logo_url);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [state, action, pending] = useActionState(saveCard, {});
  const set = <K extends keyof Init>(k: K, val: Init[K]) => setV((s) => ({ ...s, [k]: val }));
  const [ns, setNs] = useState<NameStyle>(nameStyleOf(initial.name_style));
  const [icon, setIcon] = useState<StampIconId>((initial.stamp_icon as StampIconId) ?? "imor");
  const [moreIcons, setMoreIcons] = useState(false);
  const setStyle = <K extends keyof NameStyle>(k: K, val: NameStyle[K]) => setNs((s) => ({ ...s, [k]: val }));
  const specific = v.qualify_kind !== "any";
  const [minText, setMinText] = useState(initial.qualify_min_pence ? (initial.qualify_min_pence / 100).toFixed(2) : "");
  const stamps = v.mode === "stamps";
  const unit = stamps ? "stamp" : "points";
  const joinKey = stamps ? "welcome_stamps" : "welcome_points";
  const joinMax = stamps ? Math.max(0, v.stamps_required - 1) : Math.max(0, v.points_required - 1);
  const custom = !SWATCHES.some((s) => s.brand.toLowerCase() === v.brand_color.toLowerCase());

  // Onboarding: once the card is saved, setup is finished and the owner lands on Home.
  useEffect(() => {
    if (welcome && state.ok) router.push("/portal");
  }, [welcome, state.ok, router]);

  const look = { ...v, logo_url: logoPreview, name_style: ns, stamp_icon: icon };
  // Specific product or service: an item, an optional minimum spend, or just a minimum spend.
  const qualifyKind = !specific ? "any" : v.qualify_item.trim() ? "item" : "min_spend";

  return (
    <form action={action} className="grid grid-cols-1 items-start gap-s-lg lg:grid-cols-12 lg:gap-s-2xl">
      <div className="flex flex-col gap-s-lg lg:col-span-7">
        <div className="hidden flex-col gap-s-xs lg:flex">
          <h1 className="text-balance font-headline text-headline-lg text-light-on-surface">{heading}</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">Decide how customers earn rewards first, then personalise your card&apos;s look.</p>
        </div>
        {/* 1. Stamps or points */}
        <section className={box}>
          <h2 className={h2}>1. Choose stamps or points</h2>
          <div role="radiogroup" aria-label="Loyalty scheme type" className="grid grid-cols-2 gap-s-sm sm:gap-s-md">
            {(
              [
                { id: "stamps", icon: "loyalty", title: "Stamps", hint: "Collect stamps to earn a reward.", short: "Collect stamps." },
                { id: "points", icon: "stars", title: "Points", hint: "Collect points to unlock rewards.", short: "Collect points." },
              ] as const
            ).map((m) => (
              <button type="button" role="radio" key={m.id} aria-checked={v.mode === m.id} onClick={() => set("mode", m.id)} className={tile(v.mode === m.id)}>
                <span className="flex items-center justify-between">
                  <MIcon name={m.icon} size={22} className="text-light-primary" />
                  {v.mode === m.id && <Check />}
                </span>
                <span className="font-title text-title-md text-light-on-surface">{m.title}</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  <span className="sm:hidden">{m.short}</span>
                  <span className="hidden sm:inline">{m.hint}</span>
                </span>
              </button>
            ))}
          </div>
          {initial.mode !== v.mode && (
            <p className="font-body text-body-sm text-light-on-surface-variant">Switching never loses anyone&apos;s {initial.mode}. They are converted.</p>
          )}
        </section>

        {/* 2. Reward and earning target */}
        <section className={`${box} sm:gap-s-lg`}>
          <h2 className={h2}>2. Reward &amp; earning target</h2>
          {stamps ? (
            <div className="grid grid-cols-1 gap-s-md sm:grid-cols-2">
              <label className="flex flex-col gap-s-xs">
                <span className={label}>{(v.stamps_per_visit ?? 1) > 1 ? "Stamps needed for reward" : "Paid purchases needed"}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={50}
                  value={v.stamps_required}
                  onChange={(e) => set("stamps_required", Math.max(2, Math.min(50, Math.floor(+e.target.value || 2))))}
                  className={`${input} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-s-xs">
                <span className={label}>Your reward</span>
                <input value={v.reward_text} onChange={(e) => set("reward_text", e.target.value)} maxLength={60} placeholder="e.g. Regular hot drink" className={input} />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-s-md sm:grid-cols-3">
              <label className="flex flex-col gap-s-xs">
                <span className={label}>Points per purchase</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  value={v.points_per_visit}
                  onChange={(e) => set("points_per_visit", Math.max(1, Math.floor(+e.target.value || 1)))}
                  className={`${input} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-s-xs">
                <span className={label}>Points needed for reward</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  value={v.points_required}
                  onChange={(e) => set("points_required", Math.max(1, Math.floor(+e.target.value || 1)))}
                  className={`${input} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-s-xs">
                <span className={label}>Your reward</span>
                <input value={v.reward_text} onChange={(e) => set("reward_text", e.target.value)} maxLength={60} placeholder="e.g. Regular hot drink" className={input} />
              </label>
            </div>
          )}

          <div className="flex flex-col gap-s-md border-t border-light-outline-variant pt-s-md">
            <h3 className="font-title text-title-md text-light-on-surface">What earns a {stamps ? "stamp" : "points"}?</h3>
            <div role="radiogroup" aria-label="Qualifying purchase rule" className="flex flex-col gap-s-sm sm:flex-row sm:flex-wrap">
              <button type="button" role="radio" aria-checked={!specific} onClick={() => set("qualify_kind", "any")} className={pill(!specific)}>
                Any purchase
              </button>
              <button type="button" role="radio" aria-checked={specific} onClick={() => set("qualify_kind", "item")} className={pill(specific)}>
                Specific product or service
              </button>
            </div>
            {specific && (
              <div className="grid grid-cols-1 gap-s-md sm:grid-cols-2">
                <label className="flex flex-col gap-s-xs">
                  <span className={label}>Qualifying item or service</span>
                  <input value={v.qualify_item} onChange={(e) => set("qualify_item", e.target.value)} maxLength={60} placeholder="e.g. Premium wash" className={input} />
                </label>
                <label className="flex flex-col gap-s-xs">
                  <span className={label}>Optional minimum spend (£)</span>
                  <input value={minText} onChange={(e) => setMinText(e.target.value)} inputMode="decimal" placeholder="e.g. 5.00" className={`${input} tabular-nums`} />
                </label>
              </div>
            )}
            <div className="flex items-center gap-s-sm rounded-st-md bg-light-surface-container px-s-lg py-s-md">
              <MIcon name="info" size={20} className="text-light-primary" />
              <p className="font-body text-body-md text-light-on-primary-container">{cardSummary(look)}</p>
            </div>
          </div>
        </section>

        {/* 3. Stamp & Points Approval */}
        <section className={box}>
          <div className="flex flex-col gap-s-xs">
            <h2 className={h2}>3. Stamp &amp; Points Approval</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              <span className="sm:hidden">Choose what happens when staff scan a card.</span>
              <span className="hidden sm:inline">Choose what happens when staff scan a customer&apos;s card. You can switch at any time.</span>
            </p>
          </div>
          <div role="radiogroup" aria-label="Approval mode" className="grid grid-cols-1 gap-s-sm sm:grid-cols-2 sm:gap-s-md">
            {(
              [
                { id: "auto", title: "Automatic", hint: `Scanning adds the ${unit === "stamp" ? "stamp" : "points"}. No extra tap.` },
                { id: "staff", title: "Staff approval", hint: "Staff confirm the purchase qualifies with one tap." },
              ] as const
            ).map((m) => (
              <button type="button" role="radio" key={m.id} aria-checked={v.approval_mode === m.id} onClick={() => set("approval_mode", m.id)} className={tile(v.approval_mode === m.id)}>
                <span className="flex items-center justify-between gap-s-sm">
                  <span className="flex flex-wrap items-center gap-s-xs">
                    <span className="font-title text-title-md text-light-on-surface">{m.title}</span>
                    {m.id === "staff" && specific && (
                      <span className="rounded-full bg-light-surface-container px-s-sm py-s-xs font-label text-label-sm text-light-primary">Recommended</span>
                    )}
                  </span>
                  {v.approval_mode === m.id && <Check />}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">{m.hint}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Card appearance & extras */}
        <section className={`${box} sm:gap-s-lg`}>
          <h2 className={h2}>4. Card appearance &amp; extras</h2>
          <div className="grid grid-cols-1 gap-s-md sm:grid-cols-2 sm:gap-s-lg">
            <div className="flex flex-col gap-s-xs">
              <span className={label}>Card colour</span>
              <div className="flex flex-wrap items-center gap-s-sm pt-s-xs">
                {SWATCHES.map((s) => {
                  const on = s.brand.toLowerCase() === v.brand_color.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={s.brand}
                      aria-label={s.label}
                      aria-pressed={on}
                      onClick={() => setV((x) => ({ ...x, brand_color: s.brand, accent_color: s.accent }))}
                      className={`h-[40px] w-[40px] rounded-full p-s-xs ${focus} ${on ? "border-2 border-light-primary" : "border border-light-outline-variant"}`}
                    >
                      <span className="block h-full w-full rounded-full" style={{ background: s.brand }} />
                    </button>
                  );
                })}
                <label
                  title="Your own colour"
                  className={`relative h-[40px] w-[40px] cursor-pointer rounded-full p-s-xs focus-within:ring-2 focus-within:ring-brand-purple ${custom ? "border-2 border-light-primary" : "border border-light-outline-variant"}`}
                >
                  <span
                    className="flex h-full w-full items-center justify-center rounded-full"
                    style={{ background: custom ? v.brand_color : "conic-gradient(#e11d48,#f59e0b,#16a34a,#2563eb,#9333ea,#e11d48)" }}
                  >
                    {!custom && <MIcon name="add" size={16} className="text-white" />}
                  </span>
                  <input type="color" aria-label="Your own card colour" value={v.brand_color} onChange={(e) => set("brand_color", e.target.value)} className="sr-only" />
                </label>
              </div>
            </div>
            <div className="flex flex-col gap-s-xs">
              <span className={label}>Stamp icon</span>
              <div role="radiogroup" aria-label="Stamp icon" className="flex flex-wrap items-center gap-s-xs pt-s-xs">
                {STAMP_ICONS.filter((s) => moreIcons || MAIN_ICONS.includes(s.id) || s.id === icon).map((s) => {
                  const on = icon === s.id;
                  return (
                    <button
                      type="button"
                      role="radio"
                      key={s.id}
                      aria-checked={on}
                      aria-label={s.label}
                      title={s.label}
                      onClick={() => setIcon(s.id)}
                      className={`flex h-[40px] w-[40px] items-center justify-center rounded-st border ${focus} ${on ? "border-light-primary bg-light-surface-container" : "border-light-outline-variant bg-light-surface hover:border-light-primary"}`}
                    >
                      <StampIcon id={s.id} color={on ? "#6826d4" : "#4a4458"} cut={on ? "#f3edfc" : "#ffffff"} size={20} />
                    </button>
                  );
                })}
                {!moreIcons && (
                  <button
                    type="button"
                    onClick={() => setMoreIcons(true)}
                    className={`inline-flex h-[40px] items-center rounded-st px-s-sm font-label text-label-md text-light-primary hover:underline ${focus}`}
                  >
                    More
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-s-md border-t border-light-outline-variant pt-s-md sm:grid-cols-2">
            <label className="flex flex-col gap-s-xs">
              <span className={label}>Free {stamps ? "stamps" : "points"} for joining (optional)</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={joinMax}
                value={v[joinKey]}
                onChange={(e) => set(joinKey, Math.max(0, Math.min(joinMax, Math.floor(+e.target.value || 0))))}
                className={`${input} tabular-nums`}
              />
            </label>
            <div className="flex flex-col gap-s-xs">
              <span className={label}>Business logo (optional)</span>
              <div className="flex items-center gap-s-sm">
                <label className={`inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-s-sm rounded-st border border-light-outline-variant bg-light-surface px-s-lg py-s-sm font-label text-label-md text-light-on-surface hover:border-light-primary focus-within:ring-2 focus-within:ring-brand-purple`}>
                  {logoPreview ? (
                    <Image src={logoPreview} alt="" width={64} height={24} unoptimized className="h-[24px] w-auto max-w-[64px] object-contain" />
                  ) : (
                    <MIcon name="upload" size={18} />
                  )}
                  <span>{logoPreview ? "Change logo" : "Upload logo"}</span>
                  <input
                    type="file"
                    name="logo"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setLogoPreview(URL.createObjectURL(f));
                        setRemoveLogo(false);
                      }
                    }}
                  />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoPreview(null);
                      setRemoveLogo(true);
                    }}
                    className="min-h-[44px] px-s-sm font-label text-label-md text-light-primary hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
          <details className="group border-t border-light-outline-variant pt-s-md">
            <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between font-label text-label-md text-light-primary [&::-webkit-details-marker]:hidden">
              <span>
                Advanced design options<span className="hidden sm:inline"> (font, text size &amp; spacing)</span>
              </span>
              <MIcon name="expand_more" size={20} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid grid-cols-1 gap-s-md pt-s-md sm:grid-cols-3">
              <label className="flex flex-col gap-s-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">Card font</span>
                <select value={ns.font} onChange={(e) => setStyle("font", e.target.value)} className={select}>
                  {FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.family} ({f.label}){f.id === "inter" ? " · Default" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-s-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">Title size</span>
                <select value={ns.size} onChange={(e) => setStyle("size", e.target.value)} className={select}>
                  {NAME_SIZES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {({ s: "Small", m: "Standard", l: "Large", xl: "Extra large" } as Record<string, string>)[s.id] ?? s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-s-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">Letter spacing</span>
                <select value={ns.spacing} onChange={(e) => setStyle("spacing", e.target.value)} className={select}>
                  {SPACINGS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-s-xs sm:col-span-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">Business name on the card</span>
                <input value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={60} className={`${select} px-s-md`} />
              </label>
              <div className="flex gap-s-md">
                <label className="flex flex-col gap-s-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Name colour</span>
                  <span className="flex items-center gap-s-xs">
                    <input
                      type="color"
                      aria-label="Name colour"
                      value={ns.color ?? textOn(v.brand_color)}
                      onChange={(e) => setStyle("color", e.target.value)}
                      className="h-[44px] w-[44px] cursor-pointer rounded-st border border-light-outline bg-light-surface p-s-xs"
                    />
                    {ns.color && (
                      <button type="button" onClick={() => setStyle("color", null)} className="font-label text-label-sm text-light-primary hover:underline">
                        Auto
                      </button>
                    )}
                  </span>
                </label>
                <label className="flex flex-col gap-s-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Stamp colour</span>
                  <input
                    type="color"
                    aria-label="Stamp colour"
                    value={v.accent_color}
                    onChange={(e) => set("accent_color", e.target.value)}
                    className="h-[44px] w-[44px] cursor-pointer rounded-st border border-light-outline bg-light-surface p-s-xs"
                  />
                </label>
              </div>
            </div>
          </details>
        </section>

        {/* Everything the server needs */}
        {(["name", "reward_text", "mode", "stamps_required", "points_per_visit", "points_required", "welcome_stamps", "welcome_points", "brand_color", "accent_color", "approval_mode"] as const).map((k) => (
          <input key={k} type="hidden" name={k} value={String(v[k])} />
        ))}
        <input type="hidden" name="qualify_kind" value={qualifyKind} />
        <input type="hidden" name="qualify_item" value={specific ? v.qualify_item : ""} />
        <input type="hidden" name="qualify_min" value={specific ? minText : ""} />
        <input type="hidden" name="name_font" value={ns.font} />
        <input type="hidden" name="name_size" value={ns.size} />
        <input type="hidden" name="name_color" value={ns.color ?? ""} />
        <input type="hidden" name="name_spacing" value={ns.spacing} />
        <input type="hidden" name="stamp_icon" value={icon} />
        <input type="hidden" name="remove_logo" value={removeLogo ? "1" : "0"} />

        {state.confirm && v.mode !== initial.mode && (
          <div role="alertdialog" aria-labelledby="convert-title" className="flex flex-col gap-s-sm rounded-st-lg border border-light-primary bg-light-surface-container p-s-lg">
            <p id="convert-title" className="font-title text-title-md text-light-on-surface">
              Switch {state.confirm.cards} customer card{state.confirm.cards === 1 ? "" : "s"} to {v.mode}?
            </p>
            {state.confirm.to && <p className="font-body text-body-sm text-light-on-surface-variant">{state.confirm.to}. Nobody loses anything.</p>}
            <ul className="flex flex-col gap-s-xs font-body text-body-sm text-light-on-surface">
              {state.confirm.samples.map((x) => (
                <li key={x.name + x.before}>
                  <span className="font-label">{x.name}:</span> {x.before} → <span className="font-label">{x.after}</span>
                </li>
              ))}
            </ul>
            {state.confirm.unlocks > 0 && (
              <p className="font-label text-label-md text-light-on-surface">
                {state.confirm.unlocks} reward{state.confirm.unlocks === 1 ? "" : "s"} will unlock straight away.
              </p>
            )}
            <div className="flex flex-wrap gap-s-sm">
              <button name="confirm_convert" value="1" disabled={pending} className={`min-h-[44px] rounded-st bg-light-primary px-s-xl font-label text-label-lg text-light-on-primary hover:bg-light-primary-hover ${focus}`}>
                Convert and save
              </button>
              <button type="button" onClick={() => set("mode", initial.mode)} className={`min-h-[44px] rounded-st border border-light-outline-variant bg-light-surface px-s-xl font-label text-label-lg text-light-on-surface ${focus}`}>
                Keep {initial.mode}
              </button>
            </div>
          </div>
        )}
        {state.error && (
          <p role="alert" className="rounded-st-md border border-light-error/40 bg-light-error-container px-s-lg py-s-md font-body text-body-md text-light-on-error-container">
            {state.error}
          </p>
        )}
        {state.ok && !welcome && (
          <p role="status" className="flex items-center gap-s-sm font-label text-label-md text-success">
            <MIcon name="check_circle" size={18} /> {state.ok}
          </p>
        )}

        <div className="flex flex-col-reverse items-center gap-s-xs pt-s-xs sm:flex-row sm:justify-between sm:gap-s-md">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {welcome ? "You can update your card design any time from My card." : "Changes reach customers' Wallet cards within a few minutes."}
          </p>
          <button
            disabled={pending}
            className={`inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-s-sm rounded-st bg-light-primary px-s-xl py-s-md text-light-on-primary hover:bg-light-primary-hover disabled:opacity-60 sm:w-auto ${focus} focus-visible:ring-offset-2`}
          >
            <span className="font-label text-label-lg">{pending ? "Saving…" : welcome ? "Save & finish setup" : "Save changes"}</span>
            {!pending && <MIcon name="check" size={18} />}
          </button>
        </div>
      </div>

      {/* Live preview: first on tablet and phone, sticky beside the form on desktop */}
      <aside className="order-first flex flex-col gap-s-md lg:sticky lg:top-[88px] lg:order-none lg:col-span-5">
        <div className="flex flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg shadow-sm sm:p-s-xl lg:gap-s-lg">
          <div className="flex items-center justify-between gap-s-sm">
            <span className="font-title text-title-md text-light-on-surface">Live card preview</span>
            <span className="rounded-full bg-light-surface-container px-s-md py-s-xs font-label text-label-sm text-light-on-primary-container">Sample customer</span>
          </div>
          <CardPreview look={look} />
          <div className="flex items-center justify-between gap-s-sm border-t border-light-outline-variant pt-s-sm">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              <span className="sm:hidden">Web preview</span>
              <span className="hidden sm:inline">Web preview · Native Apple &amp; Google Wallet use fixed pass templates.</span>
            </span>
            <Image src="/brand/imor-powered-by.png" alt="Powered by iMor" width={432} height={96} className="h-[24px] w-auto shrink-0" />
          </div>
        </div>
      </aside>
    </form>
  );
}
