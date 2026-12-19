"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { LoyaltyCard, type CardLook } from "@/components/LoyaltyCard";
import { THEMES } from "@/lib/presets";
import { frequencyOf, type StampFrequency } from "@/lib/loyalty";
import { saveCard } from "../../actions";
import {
  FONTS,
  NAME_SIZES,
  SPACINGS,
  STAMP_ICONS,
  fontById,
  nameStyleOf,
  textOn,
  type NameStyle,
  type StampIconId,
} from "@/lib/design";
import { StampIcon } from "@/components/StampIcon";

type Init = CardLook & {
  points_per_visit: number;
  max_stamps_per_day: number;
  stamp_gap_minutes: number;
  welcome_stamps: number;
  welcome_points: number;
  stamps_per_visit: number;
};

const FREQUENCIES: {
  id: StampFrequency;
  icon: string;
  title: string;
  hint: string;
}[] = [
  { id: "daily", icon: "📅", title: "Once a day", hint: "Barbers, salons" },
  {
    id: "purchase",
    icon: "🧾",
    title: "Every purchase",
    hint: "Cafés, takeaways",
  },
  { id: "unlimited", icon: "♾️", title: "No limit", hint: "Staff decide" },
];
const GAPS = [10, 30, 60];
const CAPS = [2, 3, 5, 0];

export function CardEditor({
  initial,
  welcome,
}: {
  initial: Init;
  welcome: boolean;
}) {
  const [v, setV] = useState(initial);
  const [logoPreview, setLogoPreview] = useState<string | null>(
    initial.logo_url,
  );
  const [removeLogo, setRemoveLogo] = useState(false);
  const [state, action, pending] = useActionState(saveCard, {});
  const set = <K extends keyof Init>(k: K, val: Init[K]) =>
    setV((s) => ({ ...s, [k]: val }));
  const [ns, setNs] = useState<NameStyle>(nameStyleOf(initial.name_style));
  const [icon, setIcon] = useState<StampIconId>(
    (initial.stamp_icon as StampIconId) ?? "imor",
  );
  const setStyle = <K extends keyof NameStyle>(k: K, val: NameStyle[K]) =>
    setNs((s) => ({ ...s, [k]: val }));

  return (
    <form action={action} className="mt-5 grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="flex flex-col gap-5">
        {/* Stamps or points: the first decision */}
        <section>
          <h2 className="label text-base">1. Stamps or points?</h2>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                {
                  id: "stamps",
                  title: "Stamps",
                  hint: "e.g. 10 visits = a free coffee",
                },
                {
                  id: "points",
                  title: "Points",
                  hint: "e.g. 10 points a visit, 100 points = a reward",
                },
              ] as const
            ).map((m) => (
              <button
                type="button"
                key={m.id}
                aria-pressed={v.mode === m.id}
                onClick={() => set("mode", m.id)}
                className={`relative flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-3 text-center transition ${v.mode === m.id ? "border-violet bg-[#f3edfc]" : "border-line bg-white hover:border-ink-soft"}`}
              >
                <StampIcon
                  id={m.id === "stamps" ? icon : "star"}
                  color="#6826d4"
                  cut="#ffffff"
                  size={26}
                />
                <span className="font-semibold">{m.title}</span>
                <span className="text-xs leading-snug text-ink-soft">
                  {m.hint}
                </span>
                {v.mode === m.id && (
                  <span
                    aria-hidden
                    className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-violet text-white"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                )}
              </button>
            ))}
          </div>
          {initial.mode !== v.mode && (
            <p className="mt-2 text-sm text-ink-soft">
              Switching never loses anyone&apos;s stamps. They are converted.
            </p>
          )}
        </section>

        {/* Look */}
        <section>
          <h2 className="label text-base">2. Pick a look</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {THEMES.map((t) => {
              const active =
                v.brand_color.toLowerCase() === t.brand.toLowerCase() &&
                v.accent_color.toLowerCase() === t.accent.toLowerCase();
              return (
                <button
                  type="button"
                  key={t.id}
                  onClick={() =>
                    setV((s) => ({
                      ...s,
                      brand_color: t.brand,
                      accent_color: t.accent,
                    }))
                  }
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition ${active ? "border-ink shadow-md" : "border-transparent hover:border-line"}`}
                >
                  <span
                    className="relative h-12 w-12 rounded-full"
                    style={{ background: t.brand }}
                  >
                    <span
                      className="absolute bottom-0 right-0 h-5 w-5 rounded-full border-2 border-white"
                      style={{ background: t.accent }}
                    />
                  </span>
                  <span className="text-sm">{t.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-6 text-sm text-ink-soft">
            <label className="flex items-center gap-2">
              Card colour
              <input
                type="color"
                value={v.brand_color}
                onChange={(e) => set("brand_color", e.target.value)}
                className="h-8 w-10 cursor-pointer rounded"
              />
            </label>
            <label className="flex items-center gap-2">
              Stamp colour
              <input
                type="color"
                value={v.accent_color}
                onChange={(e) => set("accent_color", e.target.value)}
                className="h-8 w-10 cursor-pointer rounded"
              />
            </label>
          </div>
          <input type="hidden" name="brand_color" value={v.brand_color} />
          <input type="hidden" name="accent_color" value={v.accent_color} />
        </section>

        {/* Logo */}
        <section>
          <h2 className="label text-base">3. Your logo (optional)</h2>
          <div className="flex items-center gap-3">
            <label className="btn-ghost cursor-pointer">
              {logoPreview ? "Change logo" : "Upload logo"}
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
                className="text-ink-soft underline underline-offset-4"
              >
                Remove
              </button>
            )}
          </div>
          <input
            type="hidden"
            name="remove_logo"
            value={removeLogo ? "1" : "0"}
          />
        </section>

        {/* Name style */}
        <section>
          <h2 className="label text-base">4. Your business name</h2>
          <label className="mb-3 block">
            <span className="sr-only">Business name on the card</span>
            <input
              value={v.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={60}
              className="field"
              aria-label="Business name on the card"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FONTS.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => setStyle("font", f.id)}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 transition ${ns.font === f.id ? "border-violet bg-soft shadow-md" : "border-line hover:border-ink-soft"}`}
              >
                <span
                  className="max-w-full truncate text-xl"
                  style={{ fontFamily: `"imor-${f.id}"`, fontWeight: f.weight }}
                >
                  {v.name || "Your business"}
                </span>
                <span className="text-xs text-ink-soft">{f.label}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">Size</span>
              <div className="flex gap-2">
                {NAME_SIZES.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => setStyle("size", s.id)}
                    className={`btn flex-1 border-2 px-2 ${ns.size === s.id ? "border-violet bg-soft" : "border-line"}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Letter spacing</span>
              <div className="flex gap-2">
                {SPACINGS.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => setStyle("spacing", s.id)}
                    className={`btn flex-1 whitespace-nowrap border-2 px-1 text-sm ${ns.spacing === s.id ? "border-violet bg-soft" : "border-line"}`}
                    style={{ letterSpacing: `${s.em}em` }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4">
            <span className="label">Colour</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStyle("color", null)}
                className={`btn border-2 px-4 ${ns.color === null ? "border-violet bg-soft" : "border-line"}`}
              >
                Automatic
              </button>
              {Array.from(
                new Set([
                  "#ffffff",
                  "#1a1a1a",
                  v.accent_color.toLowerCase(),
                  "#f4cd91",
                  "#e8b04b",
                ]),
              ).map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={`Colour ${c}`}
                  onClick={() => setStyle("color", c)}
                  className={`h-11 w-11 rounded-full border-2 ${ns.color === c ? "border-violet ring-2 ring-violet/40" : "border-line"}`}
                  style={{ background: c }}
                />
              ))}
              <label className="flex items-center gap-2 text-sm text-ink-soft">
                Any colour
                <input
                  type="color"
                  value={ns.color ?? textOn(v.brand_color)}
                  onChange={(e) => setStyle("color", e.target.value)}
                  className="h-9 w-11 cursor-pointer rounded"
                />
              </label>
            </div>
          </div>
          <input type="hidden" name="name_font" value={ns.font} />
          <input type="hidden" name="name_size" value={ns.size} />
          <input type="hidden" name="name_color" value={ns.color ?? ""} />
          <input type="hidden" name="name_spacing" value={ns.spacing} />
          <p className="mt-2 text-sm text-ink-soft">
            Font: {fontById(ns.font).label}. On iPhone and Android Wallets your
            styled name shows as the card&apos;s logo.
          </p>
        </section>

        {/* Stamp picture */}
        <section>
          <h2 className="label text-base">
            5. {v.mode === "stamps" ? "Your stamps" : "Your card icon"}
          </h2>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {STAMP_ICONS.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => setIcon(s.id)}
                title={s.label}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 transition ${icon === s.id ? "border-violet bg-soft shadow-md" : "border-line hover:border-ink-soft"}`}
              >
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-full"
                  style={{ background: v.accent_color }}
                >
                  <StampIcon
                    id={s.id}
                    color={textOn(v.accent_color)}
                    cut={v.accent_color}
                    size={26}
                  />
                </span>
                <span className="text-center text-[11px] leading-tight text-ink-soft">
                  {s.label}
                </span>
              </button>
            ))}
          </div>
          <input type="hidden" name="stamp_icon" value={icon} />
        </section>

        {/* Reward */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h2 className="label text-base">6. The reward</h2>
            <input
              value={v.reward_text}
              onChange={(e) => set("reward_text", e.target.value)}
              maxLength={60}
              className="field"
            />
          </div>
          {v.mode === "stamps" ? (
            <>
              <Stepper
                label="Stamps per purchase"
                value={v.stamps_per_visit}
                min={1}
                max={5}
                onChange={(n) => set("stamps_per_visit", n)}
              />
              <Stepper
                label="Paid stamps before the reward"
                value={v.stamps_required}
                min={2}
                max={30}
                onChange={(n) => set("stamps_required", n)}
              />
              <p className="-mt-2 text-sm text-ink-soft">
                The card shows {v.stamps_required} stamps and a gift space: the reward comes on visit {Math.ceil(v.stamps_required / Math.max(1, v.stamps_per_visit)) + 1}.
              </p>
            </>
          ) : (
            <>
              <label>
                <span className="label">Points per purchase</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  value={v.points_per_visit}
                  onChange={(e) =>
                    set(
                      "points_per_visit",
                      Math.max(1, Math.floor(+e.target.value || 1)),
                    )
                  }
                  className="field"
                />
              </label>
              <label>
                <span className="label">Points needed for reward</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  value={v.points_required}
                  onChange={(e) =>
                    set(
                      "points_required",
                      Math.max(1, Math.floor(+e.target.value || 1)),
                    )
                  }
                  className="field"
                />
              </label>
            </>
          )}
          {/* Welcome head start: stamps for stamp cards, points for points cards. Off, or any number. */}
          {(() => {
            const key =
              v.mode === "stamps" ? "welcome_stamps" : "welcome_points";
            const val = v[key];
            const max =
              v.mode === "stamps"
                ? Math.max(1, v.stamps_required - 1)
                : Math.max(1, v.points_required - 1);
            const on = val > 0;
            return (
              <div className="sm:col-span-2">
                <span className="label">
                  {v.mode === "stamps"
                    ? "Free stamps for joining"
                    : "Free points for joining"}
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-pressed={!on}
                      onClick={() => set(key, 0)}
                      className={`btn border-2 px-5 ${!on ? "border-violet bg-soft" : "border-line"}`}
                    >
                      Off
                    </button>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        set(
                          key,
                          on
                            ? val
                            : v.mode === "stamps"
                              ? 1
                              : Math.min(max, v.points_per_visit * 2),
                        )
                      }
                      className={`btn border-2 px-5 ${on ? "border-violet bg-soft" : "border-line"}`}
                    >
                      On
                    </button>
                  </div>
                  {on && (
                    <label className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={max}
                        value={val}
                        onChange={(e) =>
                          set(
                            key,
                            Math.max(
                              0,
                              Math.min(max, Math.floor(+e.target.value || 0)),
                            ),
                          )
                        }
                        className="field w-28 py-3 text-center"
                        aria-label={
                          v.mode === "stamps" ? "Free stamps" : "Free points"
                        }
                      />
                      <span className="text-ink-soft">
                        {v.mode === "stamps"
                          ? val === 1
                            ? "stamp"
                            : "stamps"
                          : "points"}
                      </span>
                    </label>
                  )}
                </div>
                <p className="mt-2 text-sm text-ink-soft">
                  {on
                    ? v.mode === "stamps"
                      ? `New customers start with ${val} of ${v.stamps_required} stamps.`
                      : `New customers start with ${val} of ${v.points_required} points.`
                    : "New customers start from zero."}
                </p>
              </div>
            );
          })()}
        </section>

        {/* How often a customer can earn a stamp */}
        <section>
          <h2 className="label text-base">
            7. When do customers{" "}
            {v.mode === "stamps" ? "get a stamp" : "earn points"}?
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {FREQUENCIES.map((f) => {
              const active = frequencyOf(v) === f.id;
              return (
                <button
                  type="button"
                  key={f.id}
                  onClick={() =>
                    setV((s) =>
                      f.id === "daily"
                        ? { ...s, max_stamps_per_day: 1, stamp_gap_minutes: 0 }
                        : f.id === "unlimited"
                          ? {
                              ...s,
                              max_stamps_per_day: 0,
                              stamp_gap_minutes: 0,
                            }
                          : frequencyOf(s) === "purchase"
                            ? s
                            : {
                                ...s,
                                max_stamps_per_day: 3,
                                stamp_gap_minutes: 30,
                              },
                    )
                  }
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-4 text-center transition ${active ? "border-violet bg-soft shadow-md" : "border-line hover:border-ink-soft"}`}
                >
                  <span className="text-3xl">{f.icon}</span>
                  <span className="font-semibold leading-tight">{f.title}</span>
                  <span className="text-xs text-ink-soft">{f.hint}</span>
                </button>
              );
            })}
          </div>
          {frequencyOf(v) === "purchase" && (
            <div className="mt-4 grid gap-4">
              <div>
                <span className="label">Wait between scans</span>
                <div className="flex gap-2">
                  {GAPS.map((g) => (
                    <button
                      type="button"
                      key={g}
                      onClick={() => set("stamp_gap_minutes", g)}
                      className={`btn flex-1 whitespace-nowrap border-2 px-2 ${v.stamp_gap_minutes === g ? "border-violet bg-soft" : "border-line"}`}
                    >
                      {g === 60 ? "1 hour" : `${g} min`}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="label">Most per day</span>
                <div className="flex gap-2">
                  {CAPS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => set("max_stamps_per_day", c)}
                      className={`btn flex-1 whitespace-nowrap border-2 px-2 ${v.max_stamps_per_day === c ? "border-violet bg-soft" : "border-line"}`}
                    >
                      {c === 0 ? "No max" : c}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <p className="mt-3 text-sm text-ink-soft">
            Buying for friends? Staff can tap +1 after scanning.
          </p>
        </section>
      </div>

      {/* Everything the server needs, in one place */}
      {(
        [
          "name",
          "reward_text",
          "mode",
          "stamps_required",
          "stamps_per_visit",
          "points_per_visit",
          "points_required",
          "welcome_stamps",
          "welcome_points",
          "max_stamps_per_day",
          "stamp_gap_minutes",
        ] as const
      ).map((k) => (
        <input key={k} type="hidden" name={k} value={String(v[k])} />
      ))}

      {/* Live preview */}
      <aside className="order-first lg:order-none">
        <div className="sticky top-6 flex flex-col items-center gap-5">
          <LoyaltyCard
            look={{
              ...v,
              logo_url: logoPreview,
              name_style: ns,
              stamp_icon: icon,
            }}
            firstName="Sam"
            stamps={Math.min(3, v.stamps_required - 1)}
            points={Math.round(v.points_required * 0.3)}
          />
          {state.error && <p className="text-center text-bad">{state.error}</p>}
          {state.confirm && v.mode !== initial.mode && (
            <div
              role="alertdialog"
              aria-labelledby="convert-title"
              className="w-full max-w-[380px] rounded-2xl border-2 border-violet bg-[#f3edfc] p-4"
            >
              <p id="convert-title" className="font-semibold">
                Switch {state.confirm.cards} customer card
                {state.confirm.cards === 1 ? "" : "s"} to {v.mode}?
              </p>
              {state.confirm.to && (
                <p className="mt-1 text-sm text-ink-soft">
                  {state.confirm.to}. Nobody loses anything.
                </p>
              )}
              <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                {state.confirm.samples.map((x) => (
                  <li key={x.name + x.before}>
                    <span className="font-semibold">{x.name}:</span> {x.before}{" "}
                    → <span className="font-semibold">{x.after}</span>
                  </li>
                ))}
              </ul>
              {state.confirm.unlocks > 0 && (
                <p className="mt-2 text-sm font-medium">
                  🎁 {state.confirm.unlocks} reward
                  {state.confirm.unlocks === 1 ? "" : "s"} will unlock straight
                  away.
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  name="confirm_convert"
                  value="1"
                  disabled={pending}
                  className="btn-primary flex-1 py-3"
                >
                  Convert and save
                </button>
                <button
                  type="button"
                  onClick={() => set("mode", initial.mode)}
                  className="btn-ghost flex-1 py-3"
                >
                  Keep {initial.mode}
                </button>
              </div>
            </div>
          )}
          {state.ok && (
            <p className="text-center font-medium text-good">✓ {state.ok}</p>
          )}
          <button
            disabled={pending}
            className="btn-primary w-full max-w-[380px] py-5 text-xl"
          >
            {pending ? "Saving…" : welcome ? "Publish my card" : "Save"}
          </button>
          {welcome && state.ok && (
            <Link
              href="/portal/poster"
              className="btn-ghost w-full max-w-[380px]"
            >
              Next: print my QR poster →
            </Link>
          )}
        </div>
      </aside>
    </form>
  );
}

/** Big − / + buttons: easy on a tablet behind the counter. */
function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label={`Fewer: ${label}`}
          className="btn-ghost h-14 w-14 p-0 text-2xl"
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          −
        </button>
        <span
          className="w-12 text-center font-display text-4xl font-semibold"
          aria-live="polite"
        >
          {value}
        </span>
        <button
          type="button"
          aria-label={`More: ${label}`}
          className="btn-ghost h-14 w-14 p-0 text-2xl"
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          +
        </button>
      </div>
    </div>
  );
}
