import { requireBusiness } from "@/lib/owner";
import { KINDS, type Kind } from "@/lib/presets";
import { bonusLabel, campaignResults, customersByAbsence, MESSAGE_GAP_DAYS, RESULT_WINDOW_DAYS } from "@/lib/winback";
import { absencePeriods } from "@/lib/winback-copy";
import { WinBack } from "./WinBack";

export const metadata = { title: "We miss you" };

export default async function WinBackPage() {
  const b = await requireBusiness();
  const [customers, results] = await Promise.all([customersByAbsence(b.id), campaignResults(b.id)]);
  const missDays = KINDS[b.kind as Kind]?.missDays ?? 30;
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">We miss you 💌</h1>
      <p className="mt-1 text-ink-soft">Send a friendly hello to customers who haven&apos;t been back.</p>
      <WinBack
        shop={b.name}
        kind={b.kind}
        bonus={bonusLabel(b)}
        periods={absencePeriods(b.kind, missDays)}
        defaultDays={missDays}
        gapDays={MESSAGE_GAP_DAYS}
        windowDays={RESULT_WINDOW_DAYS}
        customers={customers}
        results={results.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }))}
      />
    </div>
  );
}
