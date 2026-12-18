"use client";

import { useActionState, useState } from "react";
import { saveReferralAction } from "../../actions";

type Referral = { enabled: boolean; reward: string; visitsRequired: number; whoGets: "referrer" | "both"; approval: "auto" | "manual"; monthlyCap: number };

function Pick<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <section>
      <h3 className="label text-base">{label}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map(([o, text]) => (
          <button
            type="button"
            key={String(o)}
            onClick={() => onPick(o)}
            className={`rounded-xl border-2 px-4 py-2.5 text-lg ${value === o ? "border-violet bg-soft font-semibold" : "border-line"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </section>
  );
}

export function ReferralForm({ initial }: { initial: Referral }) {
  const [v, setV] = useState(initial);
  const [state, action, pending] = useActionState(saveReferralAction, {});
  const set = <K extends keyof Referral>(k: K) => (x: Referral[K]) => setV((s) => ({ ...s, [k]: x }));
  return (
    <form action={action} className="mt-10 flex max-w-2xl flex-col gap-6">
      <section className="panel flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Refer a friend 💜</h2>
          <p className="text-ink-soft">Customers get an invite link on their card. Nothing is given just for joining.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Refer a friend"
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
            <h3 className="label text-base">The reward</h3>
            <input value={v.reward} onChange={(e) => set("reward")(e.target.value)} maxLength={40} className="field" />
          </section>
          <Pick
            label="The friend must visit this many times, on different days"
            value={v.visitsRequired}
            options={[[3, "3"], [5, "5"], [10, "10"]]}
            onPick={set("visitsRequired")}
          />
          <Pick label="Who gets the reward?" value={v.whoGets} options={[["referrer", "The person who invited"], ["both", "Both of them"]]} onPick={set("whoGets")} />
          <Pick label="Give it" value={v.approval} options={[["auto", "Automatically"], ["manual", "After I approve"]]} onPick={set("approval")} />
          <Pick label="Most rewards per customer per month" value={v.monthlyCap} options={[[1, "1"], [3, "3"], [5, "5"]]} onPick={set("monthlyCap")} />
          <p className="rounded-2xl bg-soft px-4 py-3 text-sm">
            <strong>Good to know:</strong> iMor only knows a customer&apos;s first name, their phone and (if they add it) their email. It
            can&apos;t tell a brand-new customer from someone who has been coming for years without a loyalty card. That&apos;s why nothing
            is given until the friend has visited several times. In a workplace café where everyone already comes in, referrals add little;
            treats and surprises usually work better.
          </p>
        </>
      )}
      <input type="hidden" name="enabled" value={v.enabled ? "1" : "0"} />
      <input type="hidden" name="reward" value={v.reward} />
      <input type="hidden" name="visitsRequired" value={v.visitsRequired} />
      <input type="hidden" name="whoGets" value={v.whoGets} />
      <input type="hidden" name="approval" value={v.approval} />
      <input type="hidden" name="monthlyCap" value={v.monthlyCap} />
      {state.error && <p className="text-bad">{state.error}</p>}
      {state.ok && <p className="font-medium text-good">✓ {state.ok}</p>}
      <button disabled={pending} className="btn-primary max-w-sm py-5 text-xl">
        {pending ? "Saving…" : "Save refer a friend"}
      </button>
    </form>
  );
}
