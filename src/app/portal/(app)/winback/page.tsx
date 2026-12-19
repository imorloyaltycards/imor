import { requireBusiness } from "@/lib/owner";
import { KINDS, type Kind } from "@/lib/presets";
import { bonusLabel, customersByAbsence, MESSAGE_GAP_DAYS } from "@/lib/winback";
import { campaignHistory, RESULT_WINDOW_DAYS } from "@/lib/messages";
import { closuresFor } from "@/lib/settings";
import { openDaysText } from "@/lib/trading";
import { WinBack } from "./WinBack";
import { rangeFor } from "@/lib/date-range-server";
import { DateRangePicker } from "@/components/DateRangePicker";

export const metadata = { title: "We miss you" };

export default async function WinBackPage({ searchParams }: PageProps<"/portal/winback">) {
  const b = await requireBusiness();
  const range = await rangeFor("winback", await searchParams, { fallback: "3m", earliest: new Date(b.created_at) });
  const [customers, results, closures] = await Promise.all([
    customersByAbsence(b),
    campaignHistory(b.id, "winback", range),
    closuresFor(b.id),
  ]);
  const missDays = KINDS[b.kind as Kind]?.missDays ?? 30;
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">We miss you 💌</h1>
      <p className="mt-1 text-ink-soft">Send a friendly hello to customers who haven&apos;t been back.</p>
      <WinBack
        shop={b.name}
        kind={b.kind}
        bonus={bonusLabel(b)}
        periods={[...new Set([4, 7, 14, 30, missDays])].sort((x, y) => x - y)}
        openText={openDaysText(b.open_days ?? 127)}
        closures={closures.length}
        defaultDays={missDays}
        gapDays={b.winback_cooldown_days ?? MESSAGE_GAP_DAYS}
        windowDays={RESULT_WINDOW_DAYS}
        customers={customers}
        rangeControl={<DateRangePicker screen="winback" value={range} today={range.today} fallback="3m" />}
        results={results.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }))}
      />
    </div>
  );
}
