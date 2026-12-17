"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { LoyaltyCard, type CardLook } from "@/components/LoyaltyCard";
import { THEMES } from "@/lib/presets";
import { saveCard } from "../../actions";

type Init = CardLook & { points_per_visit: number; max_stamps_per_day: number; welcome_stamps: number };

export function CardEditor({ initial, welcome }: { initial: Init; welcome: boolean }) {
  const [v, setV] = useState(initial);
  const [logoPreview, setLogoPreview] = useState<string | null>(initial.logo_url);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [more, setMore] = useState(false);
  const [state, action, pending] = useActionState(saveCard, {});
  const set = <K extends keyof Init>(k: K, val: Init[K]) => setV((s) => ({ ...s, [k]: val }));

  return (
    <form action={action} className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
      <div className="flex flex-col gap-8">
        {/* Look */}
        <section>
          <h2 className="label text-base">1. Pick a look</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {THEMES.map((t) => {
              const active = v.brand_color.toLowerCase() === t.brand.toLowerCase() && v.accent_color.toLowerCase() === t.accent.toLowerCase();
              return (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setV((s) => ({ ...s, brand_color: t.brand, accent_color: t.accent }))}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 transition ${active ? "border-ink shadow-md" : "border-transparent hover:border-line"}`}
                >
                  <span className="relative h-12 w-12 rounded-full" style={{ background: t.brand }}>
                    <span className="absolute bottom-0 right-0 h-5 w-5 rounded-full border-2 border-white" style={{ background: t.accent }} />
                  </span>
                  <span className="text-sm">{t.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-6 text-sm text-ink-soft">
            <label className="flex items-center gap-2">
              Card colour
              <input type="color" value={v.brand_color} onChange={(e) => set("brand_color", e.target.value)} className="h-8 w-10 cursor-pointer rounded" />
            </label>
            <label className="flex items-center gap-2">
              Stamp colour
              <input type="color" value={v.accent_color} onChange={(e) => set("accent_color", e.target.value)} className="h-8 w-10 cursor-pointer rounded" />
            </label>
          </div>
          <input type="hidden" name="brand_color" value={v.brand_color} />
          <input type="hidden" name="accent_color" value={v.accent_color} />
        </section>

        {/* Logo */}
        <section>
          <h2 className="label text-base">2. Your logo (optional)</h2>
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
              <button type="button" onClick={() => { setLogoPreview(null); setRemoveLogo(true); }} className="text-ink-soft underline underline-offset-4">
                Remove
              </button>
            )}
          </div>
          <input type="hidden" name="remove_logo" value={removeLogo ? "1" : "0"} />
        </section>

        {/* Reward */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h2 className="label text-base">3. The reward</h2>
            <input value={v.reward_text} onChange={(e) => set("reward_text", e.target.value)} maxLength={60} className="field" />
          </div>
          {v.mode === "stamps" ? (
            <div className="sm:col-span-2">
              <span className="label">Visits needed</span>
              <div className="flex items-center gap-4">
                <button type="button" className="btn-ghost h-14 w-14 p-0 text-2xl" onClick={() => set("stamps_required", Math.max(2, v.stamps_required - 1))}>
                  −
                </button>
                <span className="w-12 text-center font-display text-4xl font-semibold">{v.stamps_required}</span>
                <button type="button" className="btn-ghost h-14 w-14 p-0 text-2xl" onClick={() => set("stamps_required", Math.min(20, v.stamps_required + 1))}>
                  +
                </button>
              </div>
              </div>
          ) : (
            <>
              <label>
                <span className="label">Points per visit</span>
                <input type="number" min={1} value={v.points_per_visit} onChange={(e) => set("points_per_visit", +e.target.value)} className="field" />
              </label>
              <label>
                <span className="label">Points for the reward</span>
                <input type="number" min={1} value={v.points_required} onChange={(e) => set("points_required", +e.target.value)} className="field" />
              </label>
            </>
          )}
        </section>

        {/* Extras, tucked away so the main screen stays simple */}
        <section>
          <button type="button" onClick={() => setMore((m) => !m)} className="text-ink-soft underline underline-offset-4">
            {more ? "Hide extra settings" : "More settings"}
          </button>
          {more && (
            <div className="panel mt-4 grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="label">Shop name on the card</span>
                <input value={v.name} onChange={(e) => set("name", e.target.value)} className="field" />
              </label>
              <div className="sm:col-span-2">
                <span className="label">Card type</span>
                <div className="flex gap-2">
                  {(["stamps", "points"] as const).map((m) => (
                    <button type="button" key={m} onClick={() => set("mode", m)} className={`btn flex-1 border-2 ${v.mode === m ? "border-ink" : "border-line"}`}>
                      {m === "stamps" ? "Stamps" : "Points"}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-ink-soft">Switching never loses anyone&apos;s stamps. They are converted.</p>
              </div>
              <label>
                <span className="label">Free stamps for joining</span>
                <input type="number" min={0} max={5} value={v.welcome_stamps} onChange={(e) => set("welcome_stamps", +e.target.value)} className="field" />
              </label>
              <label>
                <span className="label">Max stamps per day</span>
                <input type="number" min={1} max={5} value={v.max_stamps_per_day} onChange={(e) => set("max_stamps_per_day", +e.target.value)} className="field" />
              </label>
            </div>
          )}
        </section>
      </div>

      {/* Everything the server needs, in one place */}
      {(["name", "reward_text", "mode", "stamps_required", "points_per_visit", "points_required", "welcome_stamps", "max_stamps_per_day"] as const).map((k) => (
        <input key={k} type="hidden" name={k} value={String(v[k])} />
      ))}

      {/* Live preview */}
      <aside className="order-first lg:order-none">
        <div className="sticky top-6 flex flex-col items-center gap-5">
          <LoyaltyCard look={{ ...v, logo_url: logoPreview }} firstName="Sam" stamps={Math.min(3, v.stamps_required - 1)} points={Math.round(v.points_required * 0.3)} />
          {state.error && <p className="text-center text-bad">{state.error}</p>}
          {state.ok && <p className="text-center font-medium text-good">✓ {state.ok}</p>}
          <button disabled={pending} className="btn-primary w-full max-w-[380px] py-5 text-xl">
            {pending ? "Saving…" : welcome ? "Publish my card" : "Save"}
          </button>
          {welcome && state.ok && (
            <Link href="/portal/poster" className="btn-ghost w-full max-w-[380px]">
              Next: print my QR poster →
            </Link>
          )}
        </div>
      </aside>
    </form>
  );
}
