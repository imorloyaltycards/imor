"use client";

import { useActionState, useMemo, useState } from "react";
import { messageAction } from "../../../actions";
import { RecipientList } from "@/components/RecipientList";
import { ConfirmSend } from "@/components/ConfirmSend";
import {
  AUDIENCES,
  channelCounts,
  eligibility,
  inAudience,
  MESSAGE_MAX,
  type Audience,
  type RecipientRow,
} from "@/lib/message-rules";

type Props = {
  shop: string;
  rows: RecipientRow[];
  now: number;
  /** Opened from a customer's page: message just them. */
  to: string | null;
  canGroup: boolean;
  canSchedule: boolean;
  promoGap: number;
  perDay: number;
  winbackGap: number;
};

const chip = (on: boolean) =>
  `rounded-xl border-2 px-3.5 py-2 text-left font-medium transition ${on ? "border-violet bg-[#f3edfc] text-ink" : "border-line bg-white text-ink-soft hover:border-ink-soft"}`;

const HOURS = Array.from({ length: 14 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`); // 08:00 to 21:00

const ukDateInput = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/London" }); // YYYY-MM-DD

export function SendMessage(p: Props) {
  const [audience, setAudience] = useState<Audience>("one");
  const [selected, setSelected] = useState<Set<string>>(new Set(p.to ? [p.to] : []));
  const [message, setMessage] = useState("");
  const [later, setLater] = useState(false);
  const [date, setDate] = useState(ukDateInput(p.now + 86_400_000));
  const [time, setTime] = useState("10:00");
  const [state, action, pending] = useActionState(messageAction, {});

  const single = audience === "one";
  const kind = single ? "direct" : "group";
  const list = useMemo(
    () =>
      p.rows
        .filter((r) => audience === "one" || audience === "picked" || inAudience(r, audience))
        .map((r) => {
          const e = eligibility(r, kind, p.now, p.winbackGap);
          return { row: r, ok: e.ok, why: e.why };
        }),
    [p.rows, audience, kind, p.now, p.winbackGap],
  );

  const pick = (a: Audience) => {
    setAudience(a);
    setLater(false);
    // Groups start with everyone who can get it ticked; untick anyone you like.
    if (a === "one") setSelected(new Set(p.to ? [p.to] : []));
    else if (a === "picked") setSelected(new Set());
    else
      setSelected(
        new Set(
          p.rows.filter((r) => inAudience(r, a) && eligibility(r, "group", p.now, p.winbackGap).ok).map((r) => r.id),
        ),
      );
  };

  const chosen = list.filter((x) => x.ok && selected.has(x.row.id)).map((x) => x.row);
  const counts = channelCounts(chosen);
  const first = chosen[0]?.first_name ?? "Sam";
  const locked = (a: (typeof AUDIENCES)[number]) => a.premium && !p.canGroup;

  return (
    <form action={action} className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-5">
        <section className="panel">
          <h2 className="font-semibold">1. Who is it for?</h2>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AUDIENCES.map((a) => (
              <button
                type="button"
                key={a.id}
                aria-pressed={audience === a.id}
                disabled={locked(a)}
                onClick={() => pick(a.id)}
                className={`${chip(audience === a.id)} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <span className="block">
                  {a.label}
                  {locked(a) && <span className="ml-1 text-xs font-semibold text-violet">Premium</span>}
                </span>
                <span className="block text-xs font-normal text-ink-soft">{a.hint}</span>
              </button>
            ))}
          </div>
          {!p.canGroup && (
            <p className="mt-2 text-sm text-ink-soft">Messages to groups and scheduled messages are part of Premium.</p>
          )}
          <div className="mt-3">
            <RecipientList
              rows={list.map((x) => ({
                id: x.row.id,
                first_name: x.row.first_name,
                last_visit_at: x.row.last_visit_at,
                ok: x.ok,
                why: x.why,
              }))}
              selected={selected}
              onChange={setSelected}
              single={single}
              emptyText="Nobody in this group yet."
            />
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            {single
              ? `Up to ${p.perDay} messages a day to the same person.`
              : `Nobody gets more than one group message every ${p.promoGap} days, or any within ${p.winbackGap} days of a We miss you.`}{" "}
            People who tapped &quot;Stop messages&quot; never get one.
          </p>
        </section>

        <section className="panel">
          <h2 className="font-semibold">2. Message</h2>
          <label className="mt-2 block">
            <span className="label">
              Write your message <span className="font-normal text-ink-soft">({"{name}"} becomes their first name)</span>
            </span>
            <textarea
              name="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={MESSAGE_MAX}
              rows={3}
              placeholder="Hi {name}, our new winter menu starts on Monday!"
              className="field"
            />
          </label>
          <div className="mt-1 text-right text-xs text-ink-soft">
            {message.length}/{MESSAGE_MAX}
          </div>
          {p.canSchedule && !single && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <button type="button" aria-pressed={!later} onClick={() => setLater(false)} className={chip(!later)}>
                Send now
              </button>
              <button type="button" aria-pressed={later} onClick={() => setLater(true)} className={chip(later)}>
                Schedule
              </button>
              {later && (
                <>
                  <label>
                    <span className="label">Day</span>
                    <input
                      type="date"
                      name="date"
                      value={date}
                      min={ukDateInput(p.now)}
                      onChange={(e) => setDate(e.target.value)}
                      className="field py-2"
                    />
                  </label>
                  <label>
                    <span className="label">Time</span>
                    <select name="time" value={time} onChange={(e) => setTime(e.target.value)} className="field py-2">
                      {HOURS.map((h) => (
                        <option key={h}>{h}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      <aside className="order-first lg:order-none">
        <div className="flex flex-col gap-3 lg:sticky lg:top-4">
          <div className="rounded-3xl bg-plum p-4 text-white shadow-lg">
            <div className="text-xs uppercase tracking-[0.18em] text-white/60">Preview on their phone</div>
            <div className="mt-2 rounded-2xl bg-white/15 p-3.5 backdrop-blur">
              <div className="text-sm font-semibold">{p.shop}</div>
              <div className="mt-1 whitespace-pre-line break-words">
                {message ? message.replaceAll("{name}", first) : "Your message will appear here."}
              </div>
            </div>
          </div>
          <input type="hidden" name="audience" value={audience} />
          <input type="hidden" name="card_ids" value={chosen.map((c) => c.id).join(",")} />
          <input type="hidden" name="when" value={later ? "later" : "now"} />
          {state.error && <p className="text-center text-bad">{state.error}</p>}
          {state.ok && <p className="text-center font-medium text-good">✓ {state.ok}</p>}
          <ConfirmSend
            count={chosen.length}
            wallet={counts.wallet}
            email={counts.email}
            pageOnly={counts.pageOnly}
            pending={pending}
            disabled={!message.trim()}
            verb={later ? "Schedule" : "Send"}
            when={later ? `on ${date.split("-").reverse().join("/")} at ${time}` : undefined}
          />
          <p className="text-center text-xs text-ink-soft">
            Free. Arrives on their Wallet card, and by email only if they said yes to offers.
            {!single && " On iPhones, group messages update the card without a lock-screen alert."}
          </p>
        </div>
      </aside>
    </form>
  );
}
