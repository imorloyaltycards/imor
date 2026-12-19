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
import { RecipientList } from "@/components/RecipientList";
import { ConfirmSend } from "@/components/ConfirmSend";
import { channelCounts, channelText, deliveryText } from "@/lib/message-rules";

type Customer = {
  id: string;
  first_name: string;
  last_visit_at: string | null;
  wallet: "apple" | "google" | null;
  email_ok: boolean;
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
  on_wallet: number;
  emailed: number;
  page_only: number;
  email_limited: number;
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
  /** "Mon–Sat" */
  openText: string;
  /** Number of closed dates (ranges) that count. */
  closures: number;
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
    ? "0 trading days"
    : n === 1
      ? "1 trading day"
      : `${n} trading days`;
};

const chip = (on: boolean) =>
  `rounded-xl border-2 px-3.5 py-2 font-medium transition ${on ? "border-violet bg-[#f3edfc] text-ink" : "border-line bg-white text-ink-soft hover:border-ink-soft"}`;

export function WinBack(p: Props) {
  const [days, setDays] = useState(p.defaultDays);
  const [custom, setCustom] = useState(false);
  const [customDays, setCustomDays] = useState(10);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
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

  const sendable = matching.filter(canSend);
  const selectedIds = new Set(selected.map((c) => c.id));
  const setSelected = (next: Set<string>) =>
    setUnticked(new Set(sendable.filter((c) => !next.has(c.id)).map((c) => c.id)));
  const listRows = matching.map((c) => ({
    id: c.id,
    first_name: c.first_name,
    last_visit_at: c.last_visit_at,
    ok: canSend(c),
    why: c.opted_out
      ? "Turned messages off"
      : c.recently_messaged
        ? `Messaged in the last ${p.gapDays} days`
        : channelText(c),
    extra:
      `away ${away(c.days_away)}` +
      (c.usual_gap != null && c.total_visits >= MIN_VISITS_FOR_PATTERN
        ? `, usually every ${away(Math.max(1, c.usual_gap))}`
        : ""),
  }));
  const counts = channelCounts(selected);

  return (
    <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-5">
        {/* 1. Who */}
        <section className="panel">
          <h2 className="font-semibold">1. Not been back for…</h2>
          <p className="text-sm text-ink-soft">
            Counted in trading days: days you were open ({p.openText}
            {p.closures ? `, minus ${p.closures} closed date${p.closures === 1 ? "" : "s"}` : ""}).
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {p.periods.map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => {
                  setDays(d);
                  setCustom(false);
                }}
                className={chip(days === d && !custom)}
                aria-pressed={days === d && !custom}
              >
                {d} trading days
                {d === p.defaultDays && (
                  <span className="ml-1.5 rounded-full bg-violet px-2 py-0.5 text-xs text-white">
                    Recommended
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setCustom(true);
                setDays(customDays);
              }}
              className={chip(custom)}
              aria-pressed={custom}
            >
              Custom
            </button>
            <button
              type="button"
              onClick={() => setDays(SMART)}
              className={chip(days === SMART)}
              aria-pressed={days === SMART}
            >
              ✨ Overdue for their usual visit
            </button>
          </div>
          {custom && (
            <label className="mt-2 flex items-center gap-2">
              <span className="text-ink-soft">Not been back for</span>
              <input
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                value={customDays}
                onChange={(e) => {
                  const n = Math.max(1, Math.min(365, Number(e.target.value) || 1));
                  setCustomDays(n);
                  setDays(n);
                }}
                aria-label="Custom number of trading days"
                className="field w-24 py-2"
              />
              <span className="text-ink-soft">trading days</span>
            </label>
          )}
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
                  : `in ${days} trading days`}
                {cooldown > 0 &&
                  ` · ${cooldown} messaged in the last ${p.gapDays} days`}
                {optedOut > 0 && ` · ${optedOut} turned messages off`}
                {sendable.length > selected.length &&
                  ` · ${sendable.length - selected.length} unticked by you`}
              </div>
            </div>
          </div>

          {matching.length > 0 && (
            <div className="mt-3">
              <RecipientList
                rows={listRows}
                selected={selectedIds}
                onChange={setSelected}
              />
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
          <ConfirmSend
            count={selected.length}
            wallet={counts.wallet}
            email={counts.email}
            pageOnly={counts.pageOnly}
            pending={pending}
            disabled={!message.trim()}
          />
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
            <table className="w-full min-w-[680px] text-left">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sent</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Contacted
                  </th>
                  <th className="px-3 py-2.5 font-medium">How it arrived</th>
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
                    <td className="px-3 py-2.5 text-sm text-ink-soft">
                      {deliveryText(r)}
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
