"use client";

import { useActionState, useState } from "react";
import { saveRewardsAction } from "../../actions";

type Personal = { enabled: boolean; staffCanSend: boolean; presets: string[] };

export function RewardsForm({ initial }: { initial: Personal }) {
  const [v, setV] = useState(initial);
  const [adding, setAdding] = useState("");
  const [state, action, pending] = useActionState(saveRewardsAction, {});
  const add = () => {
    const t = adding.trim();
    if (t && !v.presets.includes(t)) setV((s) => ({ ...s, presets: [...s.presets, t] }));
    setAdding("");
  };

  return (
    <form action={action} className="mt-8 flex max-w-2xl flex-col gap-8">
      <section className="panel flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Send treats</h2>
          <p className="text-ink-soft">Give a customer something free, from the till or the Customers list.</p>
        </div>
        <button
          type="button"
          role="switch"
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
          <section>
            <h2 className="label text-base">Who can send treats from the till?</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  [false, "🔒", "Only me"],
                  [true, "👥", "Me and my staff"],
                ] as const
              ).map(([val, icon, label]) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => setV((s) => ({ ...s, staffCanSend: val }))}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-4 ${v.staffCanSend === val ? "border-violet bg-soft shadow-md" : "border-line"}`}
                >
                  <span className="text-3xl">{icon}</span>
                  <span className="font-semibold">{label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-ink-soft">Staff can only pick from your list. Custom treats are for you only.</p>
          </section>

          <section>
            <h2 className="label text-base">Your treat list</h2>
            <div className="flex flex-wrap gap-2">
              {v.presets.map((t) => (
                <span key={t} className="flex items-center gap-2 rounded-xl border-2 border-line bg-paper py-2 pl-4 pr-2 text-lg">
                  {t}
                  <button
                    type="button"
                    aria-label={`Remove ${t}`}
                    onClick={() => setV((s) => ({ ...s, presets: s.presets.filter((x) => x !== t) }))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-soft"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
                maxLength={40}
                placeholder="Add a treat, e.g. Free brownie"
                className="field flex-1"
              />
              <button type="button" onClick={add} className="btn-ghost">
                Add
              </button>
            </div>
          </section>
        </>
      )}

      <input type="hidden" name="personal_enabled" value={v.enabled ? "1" : "0"} />
      <input type="hidden" name="staff_can_send" value={v.staffCanSend ? "1" : "0"} />
      {v.presets.map((t) => (
        <input key={t} type="hidden" name="preset" value={t} />
      ))}

      {state.error && <p className="text-bad">{state.error}</p>}
      {state.ok && <p className="font-medium text-good">✓ {state.ok}</p>}
      <button disabled={pending} className="btn-primary max-w-sm py-5 text-xl">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
