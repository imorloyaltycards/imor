import { requireBusiness } from "@/lib/owner";
import { closuresFor } from "@/lib/settings";
import { termsFor } from "@/lib/terms";
import { ApprovalAndQualifying, Closures, MessageSettings, OpeningDays, ScanRules } from "./SettingsForms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const b = await requireBusiness();
  const closures = await closuresFor(b.id);
  const t = termsFor(b);
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">Settings</h1>
      <p className="mt-1 text-ink-soft">How your loyalty scheme works day to day.</p>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <OpeningDays openDays={b.open_days ?? 127} />
        <Closures closures={closures.map((c) => ({ id: c.id, start: c.start_date, end: c.end_date, note: c.note }))} />
        <ApprovalAndQualifying
          unit={t.unit}
          approval={b.approval_mode ?? "auto"}
          kind={(b.qualify_kind ?? "any") as "any" | "item" | "min_spend"}
          item={b.qualify_item ?? ""}
          minPence={b.qualify_min_pence ?? null}
          terms={b.programme_terms ?? ""}
        />
        <div className="flex flex-col gap-5">
<ScanRules stamps={b.mode === "stamps"} perVisit={b.stamps_per_visit ?? 1} maxPerDay={b.max_stamps_per_day} gap={b.stamp_gap_minutes} />
          <MessageSettings cooldown={b.winback_cooldown_days ?? 14} />
        </div>
      </div>
    </div>
  );
}
