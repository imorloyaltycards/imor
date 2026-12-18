import { revalidatePath } from "next/cache";
import { requireBusiness, requireOwner } from "@/lib/owner";
import { one, q } from "@/lib/db";
import { monthlyReport } from "@/lib/dashboard";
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
  const r = await monthlyReport(b, owner.name, `${await learnAppUrl()}/portal`);
  return (
    <div className="max-w-2xl">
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
    </div>
  );
}
