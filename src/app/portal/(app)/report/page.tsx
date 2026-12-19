import { revalidatePath } from "next/cache";
import { requireBusiness, requireOwner } from "@/lib/owner";
import { one, q } from "@/lib/db";
import Link from "next/link";
import { atAGlance, byWeekday, growth, monthlyReport } from "@/lib/dashboard";
import { parseRange } from "@/lib/date-range";
import { BarChart } from "@/components/BarChart";
import { hasFeature } from "@/lib/plan";
import { learnAppUrl } from "@/lib/url";

export const metadata = { title: "Monthly report" };

async function setReportEmail(fd: FormData) {
  "use server";
  const o = await requireOwner();
  await q("update owners set report_email = $2 where id = $1", [o.ownerId, fd.get("on") === "1"]);
  revalidatePath("/portal/report");
}

export default async function ReportPage() {
  const b = await requireBusiness();
  const o = await requireOwner();
  const owner = (await one<{ name: string; email: string; report_email: boolean }>("select name, email, report_email from owners where id = $1", [o.ownerId]))!;
  const allowed = hasFeature(b, "monthly_report");
  const last30 = parseRange({}, { fallback: "30d" });
  const [r, months, week, g] = await Promise.all([
    monthlyReport(b, owner.name, `${await learnAppUrl()}/portal`),
    growth(b.id),
    byWeekday(b.id),
    atAGlance(b, { key: last30.key, from: last30.from, to: last30.to, label: last30.label }),
  ]);
  const growthBars = months.map((m) => {
    const name = new Date(`${m.month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short" });
    return { label: name, value: m.members, tip: `${name}: ${m.members} members (${m.joined} joined)` };
  });
  const weekBars = week.days.map((d) => ({ label: d.label, value: d.visits, tip: `${d.name}: ${d.visits} loyalty visits` }));
  const busiestIdx = week.enough ? week.days.findIndex((d) => d.name === week.busiest) : -1;
  const quietestIdx = week.enough ? week.days.findIndex((d) => d.name === week.quietest) : -1;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl font-semibold">Monthly report 📬</h1>
      <p className="mt-1 text-lg text-ink-soft">On the 1st of each month we email you how your loyalty card did. Here&apos;s {r.monthName}&apos;s.</p>

      {allowed ? (
        <form action={setReportEmail} className="panel mt-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold">{owner.report_email ? "✅ Emailing it to you every month" : "Monthly email is off"}</div>
            <div className="text-sm text-ink-soft">Goes to {owner.email}</div>
          </div>
          <input type="hidden" name="on" value={owner.report_email ? "0" : "1"} />
          <button className={owner.report_email ? "btn-ghost py-3" : "btn-primary py-3"}>{owner.report_email ? "Turn off" : "Turn on"}</button>
        </form>
      ) : (
        <p className="panel mt-6 text-ink-soft">✨ The monthly email is part of Premium. You can still read the report here any time.</p>
      )}

      <div className="mt-6 rounded-3xl border border-line bg-paper p-6">
        <div className="text-sm text-ink-soft">Subject: {r.subject}</div>
        <pre className="mt-4 whitespace-pre-wrap font-sans text-base leading-relaxed">{r.text}</pre>
      </div>

      {/* Second-visit result, moved from Home (not one of the 6 agreed dashboard figures). */}
      <Link href="/portal/customers?show=second&range=30d" className="panel mt-6 block hover:border-violet">
        <h2 className="font-semibold">First-timers who came back</h2>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{g.cameBackSecond}</p>
        <p className="text-sm text-ink-soft">
          {g.firstTimers ? `of ${g.firstTimers} first visit${g.firstTimers === 1 ? "" : "s"} in the last 30 days` : "No first visits in the last 30 days"}
        </p>
      </Link>

      {/* Moved from Home (Stitch dashboard has no charts); the Reports screen restyle comes later in A2. */}
      <section className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="panel">
          <h2 className="font-semibold">Customer growth</h2>
          <p className="text-sm text-ink-soft">Members on your loyalty card, last 6 months</p>
          <div className="mt-3">
            <BarChart bars={growthBars} labelled={[months.length - 1]} title="Loyalty members at the end of each month" valueName="members" />
          </div>
        </div>
        <div className="panel">
          <h2 className="font-semibold">Busiest days</h2>
          <p className="text-sm text-ink-soft">Loyalty visits by day, last 8 weeks</p>
          <div className="mt-3">
            <BarChart bars={weekBars} labelled={[busiestIdx, quietestIdx].filter((i) => i >= 0)} title="Loyalty visits by day of the week" valueName="loyalty visits" />
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            {week.enough ? `${week.busiest} are busiest and ${week.quietest} are quietest for loyalty visits.` : "Not enough visits yet to spot a pattern."}
          </p>
        </div>
      </section>
    </div>
  );
}
