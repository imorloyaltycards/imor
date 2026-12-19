import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { cardInit } from "@/lib/card-init";
import { OnboardingHeader } from "@/components/portal/OnboardingHeader";
import { MIcon } from "@/components/MIcon";
import { CardEditor } from "../../(app)/card/CardEditor";

export const metadata = { title: "Design your card" };

/** Onboarding step 2, following the approved Stitch "Loyalty card designer" screens. */
export default async function SetupCardPage() {
  const b = await requireBusiness();
  return (
    <div className="flex w-full flex-1 flex-col bg-light-background font-body text-light-on-background">
      <OnboardingHeader step={2} wide back={{ href: "/portal/settings", label: "Back to business details", short: "Business details" }} />
      <main className="mx-auto flex w-full max-w-[768px] flex-1 flex-col gap-s-md px-s-lg py-s-lg sm:px-s-xl sm:py-s-xl lg:max-w-[1200px]">
        <Link href="/portal/settings" className="inline-flex items-center gap-s-xs font-label text-label-md text-light-on-surface-variant hover:text-light-primary sm:hidden">
          <MIcon name="arrow_back" size={18} /> Back to business details
        </Link>
        <div className="flex flex-col gap-s-xs lg:hidden">
          <h1 className="text-balance font-headline text-headline-md text-light-on-surface">Design your loyalty card</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">This replaces your paper card. Choose how customers earn rewards, then how the card looks.</p>
        </div>
        <CardEditor initial={cardInit(b)} welcome heading="Design your loyalty card" />
      </main>
    </div>
  );
}
