"use client";

import { useActionState, useState } from "react";
import { saveOccasionAction } from "../../actions";

type Props = {
  which: "secondVisit" | "birthday";
  title: string;
  description: string;
  daysLabel: string;
  dayOptions: number[];
  initial: { enabled: boolean; reward: string; days: number };
  note?: string;
};

/** On/off + reward + a number of days. Used for the second-visit reward and the birthday treat. */
export function OccasionForm({ which, title, description, daysLabel, dayOptions, initial, note }: Props) {
  const [v, setV] = useState(initial);
  const [state, action, pending] = useActionState(saveOccasionAction.bind(null, which), {});
  return (
    <form action={action} className="mt-10 flex max-w-2xl flex-col gap-6">
      <section className="panel flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          <p className="text-ink-soft">{description}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label={title}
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
            <h3 className="label text-base">The treat</h3>
            <input value={v.reward} onChange={(e) => setV((s) => ({ ...s, reward: e.target.value }))} maxLength={40} className="field" />
          </section>
          <section>
            <h3 className="label text-base">{daysLabel}</h3>
            <div className="flex flex-wrap gap-2">
              {dayOptions.map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => setV((s) => ({ ...s, days: d }))}
                  className={`rounded-xl border-2 px-4 py-2.5 text-lg ${v.days === d ? "border-violet bg-soft font-semibold" : "border-line"}`}
                >
                  {d} days
                </button>
              ))}
            </div>
          </section>
          {note && <p className="text-sm text-ink-soft">{note}</p>}
        </>
      )}
      <input type="hidden" name="enabled" value={v.enabled ? "1" : "0"} />
      <input type="hidden" name="reward" value={v.reward} />
      <input type="hidden" name="days" value={v.days} />
      {state.error && <p className="text-bad">{state.error}</p>}
      {state.ok && <p className="font-medium text-good">✓ {state.ok}</p>}
      <button disabled={pending} className="btn-primary max-w-sm py-5 text-xl">
        {pending ? "Saving…" : `Save ${title.toLowerCase().replace(/ [^\w]+$/u, "")}`}
      </button>
    </form>
  );
}
