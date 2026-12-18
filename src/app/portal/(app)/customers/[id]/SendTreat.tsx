"use client";

import { useActionState, useState } from "react";
import { ownerSendTreatAction } from "../../../actions";

const DAYS = [
  ["7", "1 week"],
  ["30", "1 month"],
  ["none", "No end date"],
] as const;

export function SendTreat({ cardId, name, presets }: { cardId: string; name: string; presets: string[] }) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [days, setDays] = useState<string>("30");
  // A fresh key per treat: a double click or a retry sends it once.
  const [idem] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(ownerSendTreatAction.bind(null, cardId), {});

  if (state.ok) return <div className="rounded-2xl bg-good/10 px-5 py-4 text-lg font-medium text-good">🎁 {state.ok}</div>;

  return (
    <form action={action} className="panel flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {presets.map((t) => (
          <button key={t} type="button" onClick={() => setTitle(t)} className={`btn border-2 px-4 ${title === t ? "border-violet bg-soft" : "border-line"}`}>
            {t}
          </button>
        ))}
      </div>
      <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Or type your own, e.g. Next suit clean on us" className="field" />
      <textarea
        name="message"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={300}
        rows={2}
        placeholder={`A personal note (optional), e.g. Thank you for being such a valued customer, ${name}!`}
        className="field"
      />
      <div>
        <span className="label">Use by</span>
        <div className="flex gap-2">
          {DAYS.map(([d, label]) => (
            <button key={d} type="button" onClick={() => setDays(d)} className={`btn flex-1 border-2 px-2 ${days === d ? "border-violet bg-soft" : "border-line"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <input type="hidden" name="days" value={days} />
      <input type="hidden" name="idem" value={idem} />
      {state.error && <p className="text-bad">{state.error}</p>}
      <button disabled={pending || !title.trim()} className="btn-primary py-5 text-xl disabled:opacity-50">
        {pending ? "Sending…" : `🎁 Send to ${name}`}
      </button>
    </form>
  );
}
