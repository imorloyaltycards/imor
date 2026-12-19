import { OnboardingHeader } from "@/components/portal/OnboardingHeader";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/owner";
import { KINDS } from "@/lib/presets";
import { createBusiness } from "../actions";
import { SetupForm } from "./SetupForm";

export const metadata = { title: "Set up your business" };

/** Onboarding step 1, following the approved Stitch "Business onboarding" screens (desktop, tablet, phone). */
export default async function SetupPage() {
  const o = await requireOwner();
  if (o.businessId) redirect("/portal");
  const options = Object.entries(KINDS).map(([id, k]) => ({ id, label: k.label }));
  return (
    <div className="flex w-full flex-1 flex-col bg-light-background font-body text-light-on-background">
      <OnboardingHeader step={1} />
      <main className="mx-auto flex w-full max-w-[768px] flex-1 flex-col gap-s-lg px-s-lg py-s-lg sm:gap-s-md sm:px-s-xl lg:max-w-[960px] lg:gap-s-lg lg:py-s-xl">
        <div className="flex flex-col gap-s-xs">
          <h1 className="text-balance font-headline text-headline-md text-light-on-surface lg:text-headline-lg">Tell us about your business</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            <span className="sm:hidden">Let&apos;s put your loyalty card on your customers&apos; phones. You can change anything later.</span>
            <span className="hidden sm:inline">Let&apos;s put your loyalty card on your customers&apos; phones. We&apos;ll suggest helpful defaults, and you can change anything later.</span>
          </p>
        </div>
        <SetupForm options={options} action={createBusiness} />
      </main>
    </div>
  );
}
