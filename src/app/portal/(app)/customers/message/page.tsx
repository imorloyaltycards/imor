import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { hasFeature } from "@/lib/plan";
import { campaignHistory, recipientsFor, RESULT_WINDOW_DAYS } from "@/lib/messages";
import { AUDIENCE_LABEL, DIRECT_PER_DAY, PROMO_GAP_DAYS, deliveryText } from "@/lib/message-rules";
import { rangeFor } from "@/lib/date-range-server";
import { DateRangePicker } from "@/components/DateRangePicker";
import { cancelScheduledAction } from "../../../actions";
import { SendMessage } from "./SendMessage";

export const metadata = { title: "Send a message" };

const nowMs = () => Date.now();

const when = (d: Date | string) =>
  new Date(d).toLocaleString("en-GB", {
    timeZone: "Europe/London",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default async function MessagePage({ searchParams }: PageProps<"/portal/customers/message">) {
  const b = await requireBusiness();
  const sp = await searchParams;
  const range = await rangeFor("messages", sp, { fallback: "3m", earliest: new Date(b.created_at) });
  const [rows, history] = await Promise.all([recipientsFor(b), campaignHistory(b.id, "message", range)]);
  const to = typeof sp.to === "string" && rows.some((r) => r.id === sp.to) ? sp.to : null;
  return (
    <div>
      <Link href="/portal/customers" className="text-sm text-ink-soft hover:text-ink">
        ← Customers
      </Link>
      <h1 className="mt-1 font-display text-3xl font-semibold">Send a message ✉️</h1>
      <p className="mt-1 text-ink-soft">
        News, offers or a personal note. For customers who haven&apos;t been back, use{" "}
        <Link href="/portal/winback" className="font-medium text-violet underline underline-offset-4">
          We miss you
        </Link>
        .
      </p>
      <SendMessage
        shop={b.name}
        rows={rows}
        now={nowMs()}
        to={to}
        canGroup={hasFeature(b, "broadcasts")}
        canSchedule={hasFeature(b, "scheduled_messages")}
        promoGap={PROMO_GAP_DAYS}
        perDay={DIRECT_PER_DAY}
        winbackGap={b.winback_cooldown_days ?? 14}
      />

      <section className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">Sent messages</h2>
          <DateRangePicker screen="messages" value={range} today={range.today} fallback="3m" />
        </div>
        <p className="text-sm text-ink-soft">
          &quot;Wallet&quot; means Apple or Google accepted the update; we can&apos;t see if the person read it. Visits within{" "}
          {RESULT_WINDOW_DAYS} days are a guide, not proof the message brought them in.
        </p>
        {history.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line bg-paper px-4 py-3 text-ink-soft">No messages in this period.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-3xl border border-line bg-paper">
            <table className="w-full min-w-[680px] text-left">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Message</th>
                  <th className="px-3 py-2.5 text-right font-medium">Contacted</th>
                  <th className="px-3 py-2.5 font-medium">How it arrived</th>
                  <th className="px-4 py-2.5 text-right font-medium">Visited within {RESULT_WINDOW_DAYS} days</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id} className="border-t border-line align-top">
                    <td className="max-w-[300px] px-4 py-2.5">
                      <div className="text-sm text-ink-soft">
                        {r.status === "scheduled" ? (
                          <span className="font-medium text-violet">Scheduled for {when(r.scheduled_for!)}</span>
                        ) : (
                          when(r.created_at)
                        )}
                        {" · "}
                        {AUDIENCE_LABEL[r.audience ?? ""] ?? "Customers"}
                        {r.counting && " · still counting"}
                      </div>
                      <div className="truncate">{r.message.replaceAll("{name}", "…")}</div>
                      {r.status === "scheduled" && (
                        <form action={cancelScheduledAction} className="mt-1">
                          <input type="hidden" name="id" value={r.id} />
                          <button className="text-sm font-medium text-bad underline underline-offset-4">Cancel</button>
                        </form>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.status === "scheduled" ? r.planned : r.sent}
                      {r.skipped > 0 && <div className="text-xs text-ink-soft">{r.skipped} skipped</div>}
                    </td>
                    <td className="px-3 py-2.5 text-sm text-ink-soft">{r.status === "scheduled" ? "Not sent yet" : deliveryText(r)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {r.status === "scheduled" ? "–" : `${r.came_back}${r.sent ? ` (${Math.round((r.came_back / r.sent) * 100)}%)` : ""}`}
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
