"use client";

import { useActionState, useState } from "react";
import {
  addClosureAction,
  removeClosureAction,
  saveMessageSettingsAction,
  saveOpeningDaysAction,
  saveQualifyingAction,
  saveScanRulesAction,
} from "../../actions";
import { DAY_NAMES, openOnWeekday } from "@/lib/trading";

type S = { error?: string; ok?: string };
const Msg = ({ s }: { s: S }) =>
  s.error ? <p className="text-bad">{s.error}</p> : s.ok ? <p className="font-medium text-good">✓ {s.ok}</p> : null;
const choice = (on: boolean) =>
  `flex cursor-pointer items-start gap-3 rounded-xl border-2 px-3.5 py-2.5 transition ${on ? "border-violet bg-[#f3edfc]" : "border-line bg-white hover:border-ink-soft"}`;
const ukShort = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function OpeningDays({ openDays }: { openDays: number }) {
  const [mask, setMask] = useState(openDays);
  const [s, action, pending] = useActionState(saveOpeningDaysAction, {});
  return (
    <form action={action} className="panel flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Opening days</h2>
        <p className="text-sm text-ink-soft">Used to count &quot;not been back&quot; in days you were open.</p>
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Opening days">
        {DAY_NAMES.map((d, i) => {
          const on = openOnWeekday(mask, i);
          return (
            <label key={d} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 font-semibold ${on ? "border-violet bg-violet text-white" : "border-line bg-white text-ink-soft"}`}>
              <input type="checkbox" className="sr-only" name={`d${i}`} value="1" checked={on} onChange={() => setMask(mask ^ (1 << i))} />
              {d}
            </label>
          );
        })}
      </div>
      <Msg s={s} />
      <button disabled={pending} className="btn-primary py-3">
        {pending ? "Saving…" : "Save opening days"}
      </button>
    </form>
  );
}

export function Closures({ closures }: { closures: { id: string; start: string; end: string; note: string | null }[] }) {
  const [s, action, pending] = useActionState(addClosureAction, {});
  return (
    <section className="panel flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Closed dates</h2>
        <p className="text-sm text-ink-soft">Holidays or other days you&apos;re shut. They don&apos;t count towards &quot;not been back&quot;.</p>
      </div>
      {closures.length > 0 ? (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {closures.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{c.start === c.end ? ukShort(c.start) : `${ukShort(c.start)} – ${ukShort(c.end)}`}</div>
                {c.note && <div className="truncate text-sm text-ink-soft">{c.note}</div>}
              </div>
              <form action={removeClosureAction}>
                <input type="hidden" name="id" value={c.id} />
                <button className="text-sm font-medium text-bad underline underline-offset-4" aria-label={`Remove closure ${c.start}`}>
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-cream px-3.5 py-2.5 text-ink-soft">No closed dates.</p>
      )}
      <form action={action} className="grid grid-cols-2 items-end gap-2">
        <label>
          <span className="label">From</span>
          <input type="date" name="start" required className="field py-2" />
        </label>
        <label>
          <span className="label">To (optional)</span>
          <input type="date" name="end" className="field py-2" />
        </label>
        <label className="col-span-2">
          <span className="label">Note (optional)</span>
          <input name="note" maxLength={80} placeholder="e.g. Christmas" className="field py-2" />
        </label>
        <button disabled={pending} className="btn-primary col-span-2 py-2.5">
          {pending ? "Adding…" : "Add"}
        </button>
      </form>
      <Msg s={s} />
    </section>
  );
}

export function ApprovalAndQualifying(p: {
  unit: string;
  approval: "auto" | "staff";
  kind: "any" | "item" | "min_spend";
  item: string;
  minPence: number | null;
  terms: string;
}) {
  const [kind, setKind] = useState(p.kind);
  const [approval, setApproval] = useState(p.approval);
  const [s, action, pending] = useActionState(saveQualifyingAction, {});
  const condition = kind !== "any";
  return (
    <form action={action} className="panel flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">What counts as a purchase?</h2>
        <p className="text-sm text-ink-soft">Shown to customers and staff. Staff check it; no amounts are entered and no sales data comes to iMor.</p>
      </div>
      <label className={choice(kind === "any")}>
        <input type="radio" name="qualify_kind" value="any" checked={kind === "any"} onChange={() => setKind("any")} className="mt-1 h-5 w-5 accent-violet" />
        <span className="font-medium">Any purchase</span>
      </label>
      <label className={choice(kind === "item")}>
        <input type="radio" name="qualify_kind" value="item" checked={kind === "item"} onChange={() => setKind("item")} className="mt-1 h-5 w-5 accent-violet" />
        <span className="min-w-0 flex-1">
          <span className="font-medium">A particular product or service</span>
          {kind === "item" && (
            <input name="qualify_item" defaultValue={p.item} maxLength={60} aria-label="Which product or service" placeholder="e.g. Hot drinks, Premium car wash" className="field mt-2 py-2" />
          )}
        </span>
      </label>
      <label className={choice(kind === "min_spend")}>
        <input type="radio" name="qualify_kind" value="min_spend" checked={kind === "min_spend"} onChange={() => setKind("min_spend")} className="mt-1 h-5 w-5 accent-violet" />
        <span className="min-w-0 flex-1">
          <span className="font-medium">A minimum spend</span>
          {kind === "min_spend" && (
            <span className="mt-2 flex items-center gap-2">
              <span className="text-lg">£</span>
              <input name="qualify_min" inputMode="decimal" defaultValue={p.minPence ? (p.minPence / 100).toFixed(2) : ""} aria-label="Minimum spend in pounds" placeholder="5.00" className="field w-32 py-2" />
              <span className="text-ink-soft">or more</span>
            </span>
          )}
        </span>
      </label>
      <label>
        <span className="label">Other terms (optional)</span>
        <input name="programme_terms" defaultValue={p.terms} maxLength={200} placeholder="e.g. One stamp per visit. Not with other offers." className="field py-2" />
      </label>

      <div className="mt-1">
        <h2 className="font-semibold">Stamp &amp; Points Approval</h2>
        <p className="text-sm text-ink-soft">What happens when staff scan a card.</p>
      </div>
      <label className={choice(approval === "auto")}>
        <input type="radio" name="approval_mode" value="auto" checked={approval === "auto"} onChange={() => setApproval("auto")} className="mt-1 h-5 w-5 accent-violet" />
        <span>
          <span className="block font-medium">Automatic</span>
          <span className="block text-sm text-ink-soft">A valid scan adds the {p.unit}s straight away. No extra tap.</span>
        </span>
      </label>
      <label className={choice(approval === "staff")}>
        <input type="radio" name="approval_mode" value="staff" checked={approval === "staff"} onChange={() => setApproval("staff")} className="mt-1 h-5 w-5 accent-violet" />
        <span>
          <span className="block font-medium">Staff approval</span>
          <span className="block text-sm text-ink-soft">The scan shows the customer and your terms. Staff tap Confirm &amp; add {p.unit}.</span>
        </span>
      </label>
      {condition && approval === "auto" && (
        <p className="rounded-xl bg-[#fff6db] px-3.5 py-2.5 text-sm">
          Tip: with a product or minimum spend set, <b>Staff approval</b> is recommended so staff check each purchase. It&apos;s your choice.
        </p>
      )}
      <Msg s={s} />
      <button disabled={pending} className="btn-primary py-3">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

export function MessageSettings({ cooldown }: { cooldown: number }) {
  const [s, action, pending] = useActionState(saveMessageSettingsAction, {});
  return (
    <form action={action} className="panel flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Messages</h2>
        <p className="text-sm text-ink-soft">
          After a &quot;We miss you&quot;, how long before that customer can get another one, or a group message.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[14, 21, 30].map((d) => (
          <label key={d} className={`${choice(false)} justify-center has-[:checked]:border-violet has-[:checked]:bg-[#f3edfc]`}>
            <input type="radio" name="winback_cooldown_days" value={d} defaultChecked={cooldown === d} className="sr-only" />
            <span className="font-medium">{d} days</span>
          </label>
        ))}
      </div>
      <Msg s={s} />
      <button disabled={pending} className="btn-primary py-3">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

/** How often a card can earn, and stamps per purchase (moved here from My card, as in the Stitch settings screen). */
export function ScanRules(p: { stamps: boolean; perVisit: number; maxPerDay: number; gap: number }) {
  const [s, action, pending] = useActionState(saveScanRulesAction, {});
  const initial = p.maxPerDay === 1 && !p.gap ? "daily" : p.maxPerDay === 0 && !p.gap ? "unlimited" : "purchase";
  const [freq, setFreq] = useState<"daily" | "purchase" | "unlimited">(initial);
  return (
    <form action={action} className="panel flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Scan &amp; reward rules</h2>
        <p className="text-sm text-ink-soft">Repeat scans inside these limits are blocked and logged.</p>
      </div>
      {p.stamps && (
        <label className="flex items-center justify-between gap-3">
          <span className="font-medium">Stamps per purchase</span>
          <select name="stamps_per_visit" defaultValue={p.perVisit} className="field w-24 py-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid gap-2">
        {(
          [
            ["daily", "Once a day", "One per customer per day"],
            ["purchase", "Every purchase", "With a short wait between scans"],
            ["unlimited", "No limit", "Staff decide"],
          ] as const
        ).map(([id, title, hint]) => (
          <label key={id} className={choice(freq === id)}>
            <input type="radio" name="frequency" value={id} checked={freq === id} onChange={() => setFreq(id)} className="mt-1 h-5 w-5 accent-violet" />
            <span>
              <span className="font-medium">{title}</span>
              <span className="block text-sm text-ink-soft">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {freq === "purchase" && (
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">Wait between scans</span>
            <select name="stamp_gap_minutes" defaultValue={p.gap || 30} className="field py-2">
              {[10, 30, 60].map((g) => (
                <option key={g} value={g}>
                  {g === 60 ? "1 hour" : `${g} minutes`}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Most per day</span>
            <select name="max_stamps_per_day" defaultValue={p.maxPerDay === 1 ? 3 : p.maxPerDay} className="field py-2">
              {[2, 3, 5, 0].map((c) => (
                <option key={c} value={c}>
                  {c === 0 ? "No maximum" : c}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <Msg s={s} />
      <button disabled={pending} className="btn-primary py-3">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
