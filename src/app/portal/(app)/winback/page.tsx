import { requireBusiness } from "@/lib/owner";
import { KINDS, type Kind } from "@/lib/presets";
import { campaignResults, customersByAbsence, MESSAGE_GAP_DAYS } from "@/lib/winback";
import { WinBack } from "./WinBack";
import { bonusLabel } from "@/lib/winback";

export const metadata = { title: "We miss you" };

export default async function WinBackPage() {
  const b = await requireBusiness();
  const [customers, results] = await Promise.all([customersByAbsence(b.id), campaignResults(b.id)]);
  const missDays = KINDS[b.kind as Kind]?.missDays ?? 30;
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">We miss you 💌</h1>
      <p className="mt-1 text-lg text-ink-soft">See who hasn&apos;t been back, and send them a friendly hello.</p>
      <WinBack
        shop={b.name}
        bonus={bonusLabel(b)}
        defaultDays={missDays}
        gapDays={MESSAGE_GAP_DAYS}
        customers={customers}
        results={results.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }))}
      />
    </div>
  );
}
