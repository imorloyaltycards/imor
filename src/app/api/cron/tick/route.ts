import { one, q } from "@/lib/db";
import { cronAllowed } from "@/lib/cron-auth";
import { runDueCampaigns } from "@/lib/messages";
import { checkBackupsFresh, runBackup, runRestoreTest } from "@/lib/backup-jobs";
import { POST as dailyJob } from "../daily/route";
import { POST as monthlyReportJob } from "../monthly-report/route";

export const maxDuration = 300;

/**
 * The one scheduled job (Cloud Scheduler, every 15 minutes, POST with header x-cron-secret).
 * Google gives 3 scheduler jobs free per account, so instead of one job per task, this runs whatever is due:
 *  - every time: scheduled customer messages
 *  - daily after 03:00 UK: off-site backup
 *  - daily after 08:00 UK: birthday treats
 *  - monthly from the 1st after 09:00 UK: monthly report emails
 *  - daily after 09:00 UK: alert if no backup succeeded in 26 hours
 *  - monthly from the 2nd after 04:00 UK: restoration test of the newest backup
 * Each daily or monthly task is claimed in cron_runs first, so it runs once even if two calls overlap.
 * If it fails, the claim is released and the next call tries again.
 */
function ukNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  // CRON_TEST_HOUR lets the local tests pretend it's a given UK hour. Never set it on a real server.
  const hour = process.env.CRON_TEST_HOUR ? Number(process.env.CRON_TEST_HOUR) : Number(parts.hour);
  return { day: `${parts.year}-${parts.month}-${parts.day}`, month: `${parts.year}-${parts.month}`, date: Number(parts.day), hour };
}

async function claim(job: string, period: string) {
  return Boolean(await one("insert into cron_runs (job, period) values ($1, $2) on conflict do nothing returning job", [job, period]));
}

async function done(job: string, period: string, result: unknown) {
  await q("update cron_runs set result = ($3::text)::jsonb where job = $1 and period = $2", [job, period, JSON.stringify(result ?? null)]);
}

export async function POST(req: Request) {
  if (!cronAllowed(req)) return new Response("Not found", { status: 404 });
  const now = ukNow();
  const inner = () => new Request("http://internal/cron", { method: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET!.trim() } });
  const ran: Record<string, unknown> = {};

  ran.messages = await runDueCampaigns().catch((e) => `error: ${e}`);

  const tasks: { job: string; period: string; due: boolean; run: () => Promise<unknown> }[] = [
    { job: "backup", period: now.day, due: now.hour >= 3, run: () => runBackup("schedule") },
    { job: "daily", period: now.day, due: now.hour >= 8, run: async () => (await dailyJob(inner())).json() },
    { job: "monthly-report", period: now.month, due: now.date > 1 || now.hour >= 9, run: async () => (await monthlyReportJob(inner())).json() },
    // Safety net: from 09:00, once a day, alert if no backup has succeeded for 26 hours.
    { job: "backup-check", period: now.day, due: now.hour >= 9, run: () => checkBackupsFresh() },
    { job: "restore-test", period: now.month, due: now.date > 2 || (now.date === 2 && now.hour >= 4), run: () => runRestoreTest("schedule") },
  ];
  for (const t of tasks) {
    if (!t.due || !(await claim(t.job, t.period))) continue;
    try {
      ran[t.job] = await t.run();
    } catch (e) {
      ran[t.job] = { ok: false, error: String((e as Error).message).slice(0, 200) };
    }
    const failed = (ran[t.job] as { ok?: boolean } | null)?.ok === false;
    // A failed task is released so the next call (15 minutes later) tries again.
    if (failed) await q("delete from cron_runs where job = $1 and period = $2", [t.job, t.period]);
    else await done(t.job, t.period, ran[t.job]);
  }
  return Response.json({ uk: now, ran });
}
