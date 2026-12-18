import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/owner";
import { KINDS } from "@/lib/presets";
import { DEFAULT_STAMP_ICON } from "@/lib/design";
import { Wordmark } from "@/components/Wordmark";
import { createBusiness } from "../actions";
import { SetupForm } from "./SetupForm";

export const metadata = { title: "Set up your business" };

export default async function SetupPage() {
  const o = await requireOwner();
  if (o.businessId) redirect("/portal");
  const options = Object.entries(KINDS).map(([id, k]) => ({
    id,
    label: k.label,
    hint: "hint" in k ? k.hint : undefined,
    icon: DEFAULT_STAMP_ICON[id] ?? "imor",
  }));
  return (
    <main className="w-full flex-1 bg-white">
      <div className="mx-auto w-full max-w-4xl px-6 pt-6 pb-0 min-[600px]:pb-12">
        <Wordmark className="text-[30px]" />
        <div className="mt-8 text-sm font-semibold uppercase tracking-[0.14em] text-violet">
          Step 1 of 2
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Tell us about your business
        </h1>
        <SetupForm options={options} action={createBusiness} />
      </div>
    </main>
  );
}
