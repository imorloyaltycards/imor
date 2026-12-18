"use client";

import { useActionState, useMemo, useState } from "react";
import { isOverdue } from "@/lib/absence";
import {
  giftPhrase,
  messageFor,
  MIN_VISITS_FOR_PATTERN,
  periodLabel,
  STYLES,
  type MessageStyle,
} from "@/lib/winback-copy";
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
type Result = {
  id: string;
  created_at: string;
  message: string;
  offer_text: string | null;
  sent: number;
  came_back: number;
  offers_used: number;
  counting: boolean;
};

type Props = {
  shop: string;
  kind: string;
  bonus: string;
  periods: number[];
  defaultDays: number;
  gapDays: number;
  windowDays: number;
  customers: Customer[];
  results: Result[];
  /** Date-range picker for the results (rendered on the server page) */
  rangeControl?: React.ReactNode;
};

const SMART = -1;
const VALID = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
];

const away = (d: number) => {
  const n = Math.floor(d);
  return n <= 0
    ? "today"
    : n === 1
      ? "1 day"
      : n < 14
        ? `${n} days`
        : n < 60
          ? `${Math.round(n / 7)} weeks`
          : `${Math.round(n / 30)} months`;
};

const chip = (on: boolean) =>
  `rounded-xl border-2 px-3.5 py-2 font-medium transition ${on ? "border-violet bg-[#f3edfc] text-ink" : "border-line bg-white text-ink-soft hover:border-ink-soft"}`;

export function WinBack(p: Props) {
  const [days, setDays] = useState(p.defaultDays);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [showList, setShowList] = useState(false);
  const [style, setStyle] = useState<MessageStyle>("friendly");
  const [offer, setOffer] = useState<"bonus" | "item">("bonus");
  const [itemText, setItemText] = useState("");
  const [valid, setValid] = useState(14);
  const [edited, setEdited] = useState<string | null>(null);
  const [state, action, pending] = useActionState(winbackAction, {});

  const gift = giftPhrase(offer, p.bonus, itemText);
  const message = edited ?? messageFor(style, p.shop, p.kind, gift);
  const withOffer = style === "offer";

  const matching = useMemo(
    () =>
      p.customers.filter((c) =>
        days === SMART ? isOverdue(c) : c.days_away >= days,
      ),
    [p.customers, days],
  );
  const canSend = (c: Customer) => !c.opted_out && !c.recently_messaged;
  const selected = matching.filter((c) => canSend(c) && !unticked.has(c.id));
  const cooldown = matching.filter(
    (c) => !c.opted_out && c.recently_messaged,
  ).length;
  const optedOut = matching.filter((c) => c.opted_out).length;
  const first = selected[0]?.first_name ?? "Sam";
  const patterned = p.customers.filter(
    (c) => c.total_visits >= MIN_VISITS_FOR_PATTERN,
  ).length;

  const toggle = (id: string) =>
    setUnticked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-5">
        {/* 1. Who */}
        <section className="panel">
          <h2 className="font-semibold">1. Not been back for…</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {p.periods.map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setDays(d)}
                className={chip(days === d)}
                aria-pressed={days === d}
              >
                {periodLabel(d)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDays(SMART)}
              className={chip(days === SMART)}
              aria-pressed={days === SMART}
            >
              ✨ Later than usual
            </button>
          </div>
          {days === SMART && (
            <p className="mt-2 text-sm text-ink-soft">
              Customers away about twice as long as they usually leave it. Uses
              each person&apos;s own visits, so only customers with{" "}
              {MIN_VISITS_FOR_PATTERN}+ visits ({patterned} so far).
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-cream px-4 py-3">
            <div className="font-display text-4xl font-semibold leading-none">
              {selected.length}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium">
                {selected.length === 1
                  ? "customer will get it"
                  : "customers will get it"}
              </div>
              <div className="text-sm text-ink-soft">
                {matching.length} not back{" "}
                {days === SMART
                  ? "as soon as usual"
                  : `in ${periodLabel(days)}`}
                {cooldown > 0 &&
                  ` · ${cooldown} messaged in the last ${p.gapDays} days`}
                {optedOut > 0 && ` · ${optedOut} turned messages off`}
                {unticked.size > 0 && ` · ${unticked.size} unticked by you`}
              </div>
            </div>
            {matching.length > 0 && (
              <button
                type="button"
                onClick={() => setShowList((s) => !s)}
                className="text-sm font-medium text-violet underline underline-offset-4"
              >
                {showList ? "Hide list" : "See who"}
              </button>
            )}
          </div>

          {showList && (
            <div className="mt-3 max-h-80 overflow-y-auto rounded-2xl border border-line">
              {matching.map((c, i) => (
                <label
                  key={c.id}
                  className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 ${i ? "border-t border-line" : ""} ${canSend(c) ? "" : "opacity-60"}`}
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-violet"
                    disabled={!canSend(c)}
                    checked={canSend(c) && !unticked.has(c.id)}
                    onChange={() => toggle(c.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{c.first_name}</div>
                    <div className="text-sm text-ink-soft">
                      Away {away(c.days_away)}
                      {c.usual_gap != null &&
                        c.total_visits >= MIN_VISITS_FOR_PATTERN &&
                        ` · usually every ${away(Math.max(1, c.usual_gap))}`}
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
        <section className="panel">
          <h2 className="font-semibold">2. Message</h2>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STYLES.map((s) => (
              <button
                type="button"
                key={s.id}
                aria-pressed={style === s.id}
                onClick={() => {
                  setStyle(s.id);
                  setEdited(null);
                }}
                className={chip(style === s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {withOffer && (
            <div className="mt-3 grid gap-3 rounded-2xl bg-cream p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={offer === "bonus"}
                  onClick={() => {
                    setOffer("bonus");
                    setEdited(null);
                  }}
                  className={chip(offer === "bonus")}
                >
                  {p.bonus}
                </button>
                <button
                  type="button"
                  aria-pressed={offer === "item"}
                  onClick={() => {
                    setOffer("item");
                    setEdited(null);
                  }}
                  className={chip(offer === "item")}
                >
                  Something free
                </button>
              </div>
              {offer === "item" && (
                <label>
                  <span className="label">What&apos;s free?</span>
                  <input
                    value={itemText}
                    onChange={(e) => {
                      setItemText(e.target.value);
                      setEdited(null);
                    }}
                    maxLength={40}
                    placeholder="e.g. Free cake with your coffee"
                    className="field"
                  />
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-ink-soft">Offer lasts</span>
                {VALID.map((v) => (
                  <button
                    type="button"
                    key={v.days}
                    aria-pressed={valid === v.days}
                    onClick={() => setValid(v.days)}
                    className={`${chip(valid === v.days)} py-1.5 text-sm`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="mt-3 block">
            <span className="label">
              {style === "custom" ? "Write your message" : "Edit if you like"}{" "}
              <span className="font-normal text-ink-soft">
                ({"{name}"} becomes their first name)
              </span>
            </span>
            <textarea
              value={message}
              onChange={(e) => setEdited(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder={`Hi {name}, ...`}
              className="field"
            />
          </label>
          <div className="mt-1 text-right text-xs text-ink-soft">
            {message.length}/300
          </div>
        </section>
      </div>

      {/* Preview + send */}
      <aside className="order-first lg:order-none">
        <form
          action={action}
          className="flex flex-col gap-3 lg:sticky lg:top-4"
        >
          <div className="rounded-3xl bg-plum p-4 text-white shadow-lg">
            <div className="text-xs uppercase tracking-[0.18em] text-white/60">
              Preview on their phone
            </div>
            <div className="mt-2 rounded-2xl bg-white/15 p-3.5 backdrop-blur">
              <div className="text-sm font-semibold">{p.shop}</div>
              <div className="mt-1 whitespace-pre-line">
                {message
                  ? message.replaceAll("{name}", first)
                  : "Your message will appear here."}
              </div>
              {withOffer && (
                <div className="mt-2 font-semibold text-gold">
                  🎁 {offer === "bonus" ? p.bonus : itemText || "Your offer"} ·{" "}
                  {VALID.find((v) => v.days === valid)?.label}
                </div>
              )}
            </div>
          </div>
          <input
            type="hidden"
            name="card_ids"
            value={selected.map((c) => c.id).join(",")}
          />
          <input type="hidden" name="message" value={message} />
          <input
            type="hidden"
            name="offer"
            value={withOffer ? offer : "none"}
          />
          <input type="hidden" name="offer_text" value={itemText} />
          <input type="hidden" name="days" value={valid} />
          {state.error && <p className="text-center text-bad">{state.error}</p>}
          {state.ok && (
            <p className="text-center font-medium text-good">✓ {state.ok}</p>
          )}
          <button
            disabled={pending || selected.length === 0 || !message.trim()}
            className="btn-primary w-full py-4 text-lg disabled:opacity-50"
          >
            {pending
              ? "Sending…"
              : selected.length
                ? `💌 Send to ${selected.length} ${selected.length === 1 ? "customer" : "customers"}`
                : "Nobody to send to"}
          </button>
          <p className="text-center text-xs text-ink-soft">
            Free. Arrives on their Wallet card, and by email only if they said
            yes to offers. Nobody gets more than one every {p.gapDays} days.
          </p>
        </form>
      </aside>

      {/* Results */}
      <section className="lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">Results</h2>
          {p.rangeControl}
        </div>
        <p className="text-sm text-ink-soft">
          Customers who recorded a visit within {p.windowDays} days of a
          message. They may have come in anyway, so treat this as a guide, not
          proof.
        </p>
        {p.results.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line bg-paper px-4 py-3 text-ink-soft">
            No messages sent in this period.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-3xl border border-line bg-paper">
            <table className="w-full min-w-[560px] text-left">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sent</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Contacted
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Visited within {p.windowDays} days
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Return rate
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Offers used
                  </th>
                </tr>
              </thead>
              <tbody>
                {p.results.map((r) => (
                  <tr key={r.id} className="border-t border-line align-top">
                    <td className="max-w-[260px] px-4 py-2.5">
                      <div className="text-sm text-ink-soft">
                        {new Date(r.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                        })}
                        {r.offer_text && ` · 🎁 ${r.offer_text}`}
                        {r.counting && " · still counting"}
                      </div>
                      <div className="truncate">
                        {r.message.replaceAll("{name}", "…")}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.sent}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.came_back}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.sent
                        ? `${Math.round((r.came_back / r.sent) * 100)}%`
                        : "–"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {r.offer_text ? r.offers_used : "–"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
