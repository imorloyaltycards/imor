import Image from "next/image";
import Link from "next/link";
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
  const step = (n: number, label: React.ReactNode, on: boolean) => (
    <div className="flex items-center gap-s-xs">
      <span
        className={`flex h-[24px] w-[24px] items-center justify-center rounded-full font-label text-label-sm tabular-nums ${on ? "bg-light-primary text-light-on-primary" : "bg-light-surface-container text-light-on-surface-variant"}`}
      >
        {n}
      </span>
      <span className={`font-label text-label-md ${on ? "text-light-on-surface" : "text-light-on-surface-variant"}`}>{label}</span>
    </div>
  );
  return (
    <div className="flex w-full flex-1 flex-col bg-light-background font-body text-light-on-background">
      <header className="border-b border-light-outline-variant bg-light-surface">
        <div className="mx-auto flex max-w-[768px] items-center justify-between gap-s-sm px-s-lg py-s-sm sm:gap-s-md sm:px-s-xl sm:py-s-md lg:max-w-[960px] lg:gap-s-lg">
          <Link href="/" aria-label="iMor home" className="inline-flex shrink-0 items-center rounded-st-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple">
            <Image src="/brand/imor-logo-transparent.png" alt="iMor Digital Loyalty Cards" width={300} height={130} priority className="h-[40px] w-auto lg:h-[48px]" />
          </Link>
          <span className="rounded-full bg-light-surface-container px-s-md py-s-xs font-label text-label-sm tabular-nums text-light-on-primary-container sm:hidden">Step 1 of 2</span>
          <nav aria-label="Onboarding progress" className="hidden items-center gap-s-sm sm:flex lg:gap-s-md">
            {step(1, "Business details", true)}
            <span aria-hidden className="h-px w-[16px] bg-light-outline-variant lg:w-[24px]" />
            {step(2, <><span className="lg:hidden">Design card</span><span className="hidden lg:inline">Design your card</span></>, false)}
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[768px] flex-1 flex-col gap-s-lg px-s-lg py-s-lg sm:gap-s-md sm:px-s-xl lg:max-w-[960px] lg:gap-s-lg lg:py-s-xl">
        <div className="flex flex-col gap-s-xs">
          <h1 className="text-balance font-headline text-headline-md text-light-on-surface lg:text-headline-lg">Tell us about your business</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            <span className="sm:hidden">We&apos;ll suggest helpful defaults—you can change anything later.</span>
            <span className="hidden sm:inline">We&apos;ll suggest helpful defaults for your loyalty card—you can change anything later.</span>
          </p>
        </div>
        <SetupForm options={options} action={createBusiness} />
      </main>
    </div>
  );
}
