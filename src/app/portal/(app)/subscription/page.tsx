import { requireBusiness } from "@/lib/owner";
import { effectiveStatus, trialDaysLeft } from "@/lib/store";
import { PLAN_LABEL } from "@/lib/plan";
import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata = { title: "Subscription" };

/** Placeholder until the Stitch subscription screen and Stripe billing (Release B) are built: shows the facts we hold. */
export default async function SubscriptionPage() {
  const b = await requireBusiness();
  const status = effectiveStatus(b);
  const plan = PLAN_LABEL[b.plan === "premium" ? "premium" : "standard"];
  const rows: [string, string][] = [
    ["Plan", plan],
    ["Status", status === "trial" ? `Free trial, ${trialDaysLeft(b)} days left` : status === "active" ? "Active" : "Paused"],
    ["Trial ends", new Date(b.trial_ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })],
  ];
  return (
    <div className="flex max-w-2xl flex-col gap-s-lg">
      <div className="flex flex-col gap-s-xs">
        <h1 className="font-headline text-headline-md text-light-on-surface">Subscription</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">Online billing is coming soon. Nothing is charged during your free trial.</p>
      </div>
      <dl className="divide-y divide-light-outline-variant rounded-st-lg border border-light-outline-variant bg-light-surface">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-s-md px-s-lg py-s-md">
            <dt className="font-label text-label-md text-light-on-surface-variant">{k}</dt>
            <dd className="font-body text-body-md text-light-on-surface">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="font-body text-body-sm text-light-on-surface-variant">
        Questions about your plan? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-label text-label-md text-light-primary hover:underline">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </div>
  );
}
