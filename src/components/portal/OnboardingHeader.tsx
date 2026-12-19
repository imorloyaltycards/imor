import Image from "next/image";
import Link from "next/link";
import { MIcon } from "@/components/MIcon";

/** Header of the two onboarding steps (Stitch "Business onboarding" and "Loyalty card designer"). */
export function OnboardingHeader({ step, back, wide }: { step: 1 | 2; back?: { href: string; label: string; short: string }; wide?: boolean }) {
  const dot = (n: number, label: React.ReactNode) => {
    const done = n < step;
    const on = n === step;
    return (
      <div className="flex items-center gap-s-xs">
        {done ? (
          <MIcon name="check" size={20} className="text-light-primary" />
        ) : (
          <span
            className={`flex h-[24px] w-[24px] items-center justify-center rounded-full font-label text-label-sm tabular-nums ${on ? "bg-light-primary text-light-on-primary" : "bg-light-surface-container text-light-on-surface-variant"}`}
          >
            {n}
          </span>
        )}
        <span className={`font-label text-label-md ${on ? "text-light-on-surface" : "text-light-on-surface-variant"}`}>{label}</span>
      </div>
    );
  };
  return (
    <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface">
      <div className={`mx-auto flex max-w-[768px] items-center justify-between gap-s-sm px-s-lg py-s-sm sm:gap-s-md sm:px-s-xl sm:py-s-md lg:gap-s-lg ${wide ? "lg:max-w-[1200px]" : "lg:max-w-[960px]"}`}>
        <div className="flex items-center gap-s-lg">
          <Link href="/" aria-label="iMor home" className="inline-flex shrink-0 items-center rounded-st-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple">
            <Image src="/brand/imor-logo-transparent.png" alt="iMor Digital Loyalty Cards" width={300} height={130} priority className="h-[40px] w-auto lg:h-[48px]" />
          </Link>
          {back && (
            <Link href={back.href} className="hidden items-center gap-s-xs font-label text-label-md text-light-on-surface-variant hover:text-light-primary sm:inline-flex">
              <MIcon name="arrow_back" size={20} />
              <span className="lg:hidden">{back.short}</span>
              <span className="hidden lg:inline">{back.label}</span>
            </Link>
          )}
        </div>
        <span className="inline-flex items-center gap-s-xs rounded-full bg-light-surface-container px-s-md py-s-xs font-label text-label-sm tabular-nums text-light-on-primary-container sm:hidden">
          Step {step} of 2
        </span>
        <nav aria-label="Onboarding progress" className="hidden items-center gap-s-sm sm:flex lg:gap-s-md">
          {dot(1, <><span className="lg:hidden">{step > 1 ? "Details" : "Business details"}</span><span className="hidden lg:inline">Business details</span></>)}
          <span aria-hidden className="h-px w-[16px] bg-light-outline-variant lg:w-[24px]" />
          {dot(2, <><span className="lg:hidden">Design card</span><span className="hidden lg:inline">Design your card</span></>)}
        </nav>
      </div>
    </header>
  );
}
