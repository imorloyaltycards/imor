import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/owner";
import { KINDS } from "@/lib/presets";
import { ActionForm } from "@/components/ActionForm";
import { createBusiness } from "../actions";

export const metadata = { title: "Set up your shop" };

export default async function SetupPage() {
  const o = await requireOwner();
  if (o.businessId) redirect("/portal");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
      <div className="text-sm font-medium uppercase tracking-[0.18em] text-ink-soft">Step 1 of 2</div>
      <h1 className="mt-2 font-display text-3xl font-semibold">Tell us about your shop</h1>
      <ActionForm action={createBusiness} submit="Next: design my card" className="mt-8 flex flex-col gap-6" submitClass="btn-primary w-full py-5">
        <div>
          <label className="label" htmlFor="business_name">
            Shop name
          </label>
          <input id="business_name" name="business_name" required placeholder="e.g. Larks Cafe" className="field" />
        </div>
        <fieldset>
          <legend className="label">What kind of shop?</legend>
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(KINDS).map(([k, v], i) => (
              <label key={k} className="cursor-pointer last:col-span-2">
                <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="peer sr-only" />
                <div className="flex flex-col items-center gap-1 rounded-2xl border-2 border-line bg-paper px-3 py-5 text-center transition peer-checked:border-ink peer-checked:shadow-md">
                  <span className="text-3xl">{v.icon}</span>
                  <span className="font-medium">{v.label}</span>
                </div>
              </label>
            ))}
          </div>
        </fieldset>
      </ActionForm>
    </main>
  );
}
