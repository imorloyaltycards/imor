"use client";

import { useActionState, useState } from "react";
import { saveSurpriseAction } from "../../actions";

type Surprise = { enabled: boolean; minVisits: number; chancePct: number; cooldownDays: number; monthlyCap: number };

function Chips<T extends number>({ label, value, options, onPick, fmt }: { label: string; value: T; options: T[]; onPick: (v: T) => void; fmt: (v: T) => string }) {
  return (
    <section>
      <h3 className="label text-base">{label}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            type="button"
            key={o}
            onClick={() => onPick(o)}
            className={`rounded-xl border-2 px-4 py-2.5 text-lg ${value === o ? "border-violet bg-soft font-semibold" : "border-line"}`}
          >
            {fmt(o)}
          </button>
        ))}
      </div>
    </section>
  );
}

export function SurpriseForm({ initial, treats }: { initial: Surprise; treats: string[] }) {
  const [v, setV] = useState(initial);
  const [state, action, pending] = useActionState(saveSurpriseAction, {});
  const set = <K extends keyof Surprise>(k: K) => (x: Surprise[K]) => setV((s) => ({ ...s, [k]: x }));
  return (
    <form action={action} className="mt-10 flex max-w-2xl flex-col gap-6">
      <section className="panel flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Surprise rewards 🎉</h2>
          <p className="text-ink-soft">Now and then, a regular wins a treat when their card is scanned. Nobody has to do anything.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Surprise rewards"
          aria-checked={v.enabled}
          onClick={() => setV((s) => ({ ...s, enabled: !s.enabled }))}
          className={`relative h-10 w-20 shrink-0 rounded-full transition ${v.enabled ? "bg-violet" : "bg-line"}`}
        >
          <span className={`absolute top-1 h-8 w-8 rounded-full bg-white shadow transition-all ${v.enabled ? "left-11" : "left-1"}`} />
          <span className="sr-only">{v.enabled ? "On" : "Off"}</span>
        </button>
      </section>
      {v.enabled && (
        <>
          <Chips label="Who can win? Customers with at least…" value={v.minVisits} options={[5, 10, 20]} onPick={set("minVisits")} fmt={(n) => `${n} visits`} />
          <Chips label="Chance on each visit" value={v.chancePct} options={[5, 10, 20]} onPick={set("chancePct")} fmt={(n) => `1 in ${Math.round(100 / n)}`} />
          <Chips label="Same customer can win again after" value={v.cooldownDays} options={[30, 60, 90]} onPick={set("cooldownDays")} fmt={(n) => `${n} days`} />
          <Chips label="Most surprises per month (whole shop)" value={v.monthlyCap} options={[5, 10, 20]} onPick={set("monthlyCap")} fmt={(n) => String(n)} />
          <p className="text-sm text-ink-soft">
            Prizes are picked from your treat list: {treats.join(", ")}. The treat goes on their card, and staff see it on the till.
          </p>
        </>
      )}
      {(["enabled", "minVisits", "chancePct", "cooldownDays", "monthlyCap"] as const).map((k) => (
        <input key={k} type="hidden" name={k} value={String(k === "enabled" ? (v.enabled ? 1 : 0) : v[k])} />
      ))}
      {state.error && <p className="text-bad">{state.error}</p>}
      {state.ok && <p className="font-medium text-good">✓ {state.ok}</p>}
      <button disabled={pending} className="btn-primary max-w-sm py-5 text-xl">
        {pending ? "Saving…" : "Save surprises"}
      </button>
    </form>
  );
}
