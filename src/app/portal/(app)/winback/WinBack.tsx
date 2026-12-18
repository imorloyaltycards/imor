"use client";

import { useActionState, useMemo, useState } from "react";
import { isOverdue } from "@/lib/absence";
import { winbackAction } from "../../actions";

type Customer = {
  id: string;
  first_name: string;
  days_away: number;
  usual_gap: number | null;
  total_visits: number;
  reachable: boolean;
  opted_out: boolean;
  recently_messaged: boolean;
};
type Result = { id: string; created_at: string; message: string; offer_text: string | null; sent: number; came_back: number; offers_used: number };

type Props = { shop: string; bonus: string; defaultDays: number; gapDays: number; customers: Customer[]; results: Result[] };

const SMART = -1;
const DURATIONS = [
  { days: 3, label: "3 days" },
  { days: 4, label: "4 days" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 21, label: "3 weeks" },
  { days: 30, label: "1 month" },
  { days: 60, label: "2 months" },
];
const VALID = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
];

type OfferKind = "none" | "bonus" | "item";

const away = (d: number) => {
  const n = Math.floor(d);
  return n <= 0 ? "today" : n === 1 ? "1 day" : n < 14 ? `${n} days` : n < 60 ? `${Math.round(n / 7)} weeks` : `${Math.round(n / 30)} months`;
};

function template(shop: string, kind: OfferKind, itemText: string, bonus: string) {
  if (kind === "none") return `Hi {name}, we miss you at ${shop}! Pop in soon, it would be lovely to see you 😊`;
  const gift = kind === "bonus" ? (bonus === "+1 bonus stamp" ? "a bonus stamp" : bonus.replace(/^\+/, "")) : itemText ? itemText.toLowerCase() : "a little treat";
  return `Hi {name}, we miss you at ${shop}! Here's ${gift} on your next visit. See you soon 😊`;
}

export function WinBack(p: Props) {
  // Pick a sensible default from the shop type, and keep the choice in the list of buttons.
  const durations = DURATIONS.some((d) => d.days === p.defaultDays)
    ? DURATIONS
    : [...DURATIONS, { days: p.defaultDays, label: `${p.defaultDays} days` }].sort((a, b) => a.days - b.days);
  const [days, setDays] = useState(p.defaultDays);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [showList, setShowList] = useState(false);
  const [kind, setKind] = useState<OfferKind>("none");
  const [itemText, setItemText] = useState("");
  const [valid, setValid] = useState(14);
  const [edited, setEdited] = useState<string | null>(null);
  const [state, action, pending] = useActionState(winbackAction, {});

  const message = edited ?? template(p.shop, kind, itemText, p.bonus);

  const away_ = useMemo(
    () => p.customers.filter((c) => (days === SMART ? isOverdue(c) : c.days_away >= days)),
    [p.customers, days],
  );
  const canSend = (c: Customer) => !c.opted_out && !c.recently_messaged;
  const selected = away_.filter((c) => canSend(c) && !unticked.has(c.id));
  const first = selected[0]?.first_name ?? "Sam";

  const toggle = (id: string) =>
    setUnticked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-8">
        {/* 1. Who */}
        <section>
          <h2 className="label text-base">1. Not been back for…</h2>
          <div className="flex flex-wrap gap-2">
            {durations.map((d) => (
              <button
                type="button"
                key={d.days}
                onClick={() => setDays(d.days)}
                className={`btn border-2 px-4 ${days === d.days ? "border-violet bg-soft" : "border-line"}`}
              >
                {d.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDays(SMART)}
              className={`btn border-2 px-4 ${days === SMART ? "border-violet bg-soft" : "border-line"}`}
              title="Customers who are much later than usual for them"
            >
              ✨ Later than usual
            </button>
            <button type="button" onClick={() => setDays(0)} className={`btn border-2 px-4 ${days === 0 ? "border-violet bg-soft" : "border-line"}`}>
              Everyone
            </button>
          </div>
          {days === SMART && <p className="mt-2 text-sm text-ink-soft">Customers who&apos;ve been away twice as long as they usually leave it.</p>}

          <div className="panel mt-5 text-center">
            <div className="font-display text-6xl font-semibold">{away_.length}</div>
            <div className="mt-1 text-lg">
              {days === 0
                ? `${away_.length === 1 ? "customer has" : "customers have"} visited so far`
                : `${away_.length === 1 ? "customer hasn't" : "customers haven't"} been back${days === SMART ? " as soon as usual" : ` in ${durations.find((d) => d.days === days)?.label}`}`}
            </div>
            {away_.length > 0 && (
              <button type="button" onClick={() => setShowList((s) => !s)} className="mt-3 text-violet underline underline-offset-4">
                {showList ? "Hide list" : "See who"}
              </button>
            )}
          </div>

          {showList && (
            <div className="mt-4 overflow-hidden rounded-3xl border border-line bg-paper">
              {away_.map((c, i) => (
                <label key={c.id} className={`flex cursor-pointer items-center gap-4 px-5 py-3 ${i ? "border-t border-line" : ""} ${canSend(c) ? "" : "opacity-60"}`}>
                  <input
                    type="checkbox"
                    className="h-6 w-6 accent-violet"
                    disabled={!canSend(c)}
                    checked={canSend(c) && !unticked.has(c.id)}
                    onChange={() => toggle(c.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-medium">{c.first_name}</div>
                    <div className="text-sm text-ink-soft">
                      Away {away(c.days_away)}
                      {c.usual_gap != null && ` · usually every ${away(Math.max(1, c.usual_gap))}`}
                      {c.opted_out
                        ? " · turned messages off"
                        : c.recently_messaged
                          ? ` · messaged in the last ${p.gapDays} days`
                          : !c.reachable
                            ? " · sees it on their card page only"
                            : ""}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          )}
        </section>

        {/* 2. What */}
        <section>
          <h2 className="label text-base">2. What to send</h2>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { id: "none", icon: "👋", title: "Just say hello" },
                { id: "offer", icon: "🎁", title: "Hello + an offer" },
              ] as const
            ).map((o) => {
              const active = o.id === "none" ? kind === "none" : kind !== "none";
              return (
                <button
                  type="button"
                  key={o.id}
                  onClick={() => {
                    setKind(o.id === "none" ? "none" : kind === "none" ? "bonus" : kind);
                    setEdited(null);
                  }}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-5 transition ${active ? "border-violet bg-soft shadow-md" : "border-line hover:border-ink-soft"}`}
                >
                  <span className="text-4xl">{o.icon}</span>
                  <span className="text-lg font-semibold">{o.title}</span>
                </button>
              );
            })}
          </div>

          {kind !== "none" && (
            <div className="mt-4 grid gap-4">
              <div className="flex gap-2">
                <button type="button" onClick={() => { setKind("bonus"); setEdited(null); }} className={`btn flex-1 border-2 ${kind === "bonus" ? "border-violet bg-soft" : "border-line"}`}>
                  {p.bonus}
                </button>
                <button type="button" onClick={() => { setKind("item"); setEdited(null); }} className={`btn flex-1 border-2 ${kind === "item" ? "border-violet bg-soft" : "border-line"}`}>
                  Something free
                </button>
              </div>
              {kind === "item" && (
                <input
                  value={itemText}
                  onChange={(e) => { setItemText(e.target.value); setEdited(null); }}
                  maxLength={40}
                  placeholder="e.g. Free cake with your coffee"
                  className="field"
                />
              )}
              <div>
                <span className="label">Offer lasts</span>
                <div className="flex gap-2">
                  {VALID.map((v) => (
                    <button type="button" key={v.days} onClick={() => setValid(v.days)} className={`btn flex-1 border-2 ${valid === v.days ? "border-violet bg-soft" : "border-line"}`}>
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <label className="mt-4 block">
            <span className="label">Message ({"{name}"} becomes their first name)</span>
            <textarea value={message} onChange={(e) => setEdited(e.target.value)} maxLength={300} rows={3} className="field" />
          </label>
        </section>
      </div>

      {/* Preview + send */}
      <aside className="order-first lg:order-none">
        <form action={action} className="sticky top-6 flex flex-col gap-4">
          <div className="rounded-3xl bg-ink p-5 text-white shadow-lg">
            <div className="text-xs uppercase tracking-[0.18em] text-white/60">What they see on their phone</div>
            <div className="mt-3 rounded-2xl bg-white/15 p-4 backdrop-blur">
              <div className="text-sm font-semibold">{p.shop}</div>
              <div className="mt-1">{message.replaceAll("{name}", first)}</div>
              {kind !== "none" && (
                <div className="mt-2 font-semibold text-gold">
                  🎁 {kind === "bonus" ? p.bonus : itemText || "Your offer"} · {VALID.find((v) => v.days === valid)?.label}
                </div>
              )}
            </div>
          </div>
          <input type="hidden" name="card_ids" value={selected.map((c) => c.id).join(",")} />
          <input type="hidden" name="message" value={message} />
          <input type="hidden" name="offer" value={kind} />
          <input type="hidden" name="offer_text" value={itemText} />
          <input type="hidden" name="days" value={valid} />
          {state.error && <p className="text-center text-bad">{state.error}</p>}
          {state.ok && <p className="text-center font-medium text-good">✓ {state.ok}</p>}
          <button disabled={pending || selected.length === 0} className="btn-primary w-full py-5 text-xl disabled:opacity-50">
            {pending ? "Sending…" : selected.length ? `💌 Send to ${selected.length}` : "Nobody to send to"}
          </button>
          <p className="text-center text-sm text-ink-soft">
            Free: arrives on their Wallet card (and by email if they gave one). Each customer gets at most one every {p.gapDays} days.
          </p>
        </form>
      </aside>

      {/* Results */}
      {p.results.length > 0 && (
        <section className="lg:col-span-2">
          <h2 className="label text-base">Did it work?</h2>
          <div className="overflow-hidden rounded-3xl border border-line bg-paper">
            {p.results.map((r, i) => (
              <div key={r.id} className={`flex flex-wrap items-center gap-4 px-5 py-4 ${i ? "border-t border-line" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-ink-soft">
                    {new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                    {r.offer_text && ` · 🎁 ${r.offer_text}`}
                  </div>
                  <div className="truncate">{r.message.replaceAll("{name}", "…")}</div>
                </div>
                <div className="flex gap-5 text-center">
                  <div>
                    <div className="font-display text-2xl font-semibold">{r.sent}</div>
                    <div className="text-xs text-ink-soft">sent</div>
                  </div>
                  <div>
                    <div className="font-display text-2xl font-semibold text-good">{r.came_back}</div>
                    <div className="text-xs text-ink-soft">came back</div>
                  </div>
                  {r.offer_text && (
                    <div>
                      <div className="font-display text-2xl font-semibold">{r.offers_used}</div>
                      <div className="text-xs text-ink-soft">used offer</div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
