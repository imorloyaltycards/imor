import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { MIcon } from "./MIcon";
import { AUTH_PHOTOS, AuthRotator } from "./auth/AuthRotator";

/**
 * Owner sign-in / sign-up / password pages, following the approved Stitch "Business sign-in" screens:
 * - desktop (lg): deep-plum showcase panel (half) + white form panel;
 * - tablet (sm): plum panel 5/12 + form 7/12;
 * - phone: compact header, then the form in a card.
 */
const randomStart = () => Math.floor(Math.random() * AUTH_PHOTOS.length);

/** The everyday paper-card problems iMor solves, shown on the sign-up panel. */
const PAINS = ["No more lost or forgotten paper cards.", "No more broken stamps or running out of ink.", "No more printing loyalty cards.", "No extra apps or expensive equipment."];

/**
 * journey: "signup" sells the problem we solve (new businesses); "signin" (default) is for businesses already on iMor.
 * The two never share a heading.
 */
export async function AuthShell({ children, journey = "signin" }: { children: React.ReactNode; journey?: "signup" | "signin" }) {
  await connection(); // render per request, so each visit starts on a different photo
  const start = randomStart();
  return (
    <div className="grid w-full flex-1 grid-cols-1 bg-light-background font-body text-light-on-surface sm:grid-cols-12 sm:bg-light-surface">
      {/* Plum showcase panel (tablet and desktop) */}
      <aside className="hidden min-h-svh flex-col justify-between bg-deep-plum p-s-xl text-white sm:sticky sm:top-0 sm:col-span-5 sm:flex sm:h-svh lg:col-span-6 lg:p-s-2xl xl:p-s-3xl">
        <div className="flex items-center justify-between gap-s-sm">
          <Link href="/" aria-label="Back to iMor home" className="inline-flex w-fit items-center rounded-st-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-soft-lavender">
            <Image src="/brand/imor-logo-white.png" alt="iMor Digital Loyalty Cards" width={300} height={130} priority className="h-[40px] w-auto lg:h-[44px]" />
          </Link>
          <Link href="/" className="rounded-st-sm font-label text-label-sm text-soft-lavender hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-soft-lavender lg:text-label-md">
            imor.co.uk
          </Link>
        </div>
        <div className="mx-auto my-auto flex w-full max-w-lg flex-col gap-s-md py-s-md lg:gap-s-lg lg:py-s-xl">
          <div className="flex flex-col gap-s-xs lg:gap-s-sm">
            <h2 className="text-balance font-headline text-headline-md text-white lg:text-headline-lg">Turn Customers into Regulars.</h2>
            {journey === "signup" ? (
              <p className="font-headline text-headline-sm text-soft-lavender">No more paper loyalty cards.</p>
            ) : (
              <p className="text-pretty font-body text-body-md text-soft-lavender lg:text-body-lg">Your loyalty card, staff scanning and customer reminders in one place.</p>
            )}
          </div>
          {journey === "signup" && (
            <ul className="flex flex-col gap-s-xs">
              {PAINS.map((t) => (
                <li key={t} className="flex items-start gap-s-sm font-body text-body-sm text-white lg:text-body-md">
                  <MIcon name="check_circle" size={18} className="mt-[2px] shrink-0 text-soft-lavender" />
                  {t}
                </li>
              ))}
            </ul>
          )}
          <AuthRotator start={start} sizes="(min-width: 1024px) 512px, 40vw" />
        </div>
        <p className="font-body text-body-sm text-soft-lavender">{journey === "signup" ? "Works with Apple Wallet and Google Wallet." : "Business sign-in"}</p>
      </aside>

      <div className="flex min-h-svh flex-col sm:col-span-7 lg:col-span-6">
        {/* Phone header */}
        <header className="flex h-[60px] items-center justify-between border-b border-light-outline-variant bg-light-surface px-s-lg sm:hidden">
          <Link href="/" aria-label="iMor home" className="inline-flex items-center">
            <Image src="/brand/imor-logo-transparent.png" alt="iMor Digital Loyalty Cards" width={300} height={130} priority className="h-[38px] w-auto" />
          </Link>
          <Link href="/" className="font-label text-label-md text-light-primary">imor.co.uk</Link>
        </header>
        <main className="flex flex-1 flex-col justify-center px-s-lg py-s-xl sm:items-center sm:p-s-2xl lg:p-s-3xl">
          <div className="flex w-full flex-col gap-s-lg rounded-st-lg border border-light-outline-variant bg-light-surface p-s-xl sm:max-w-[380px] sm:rounded-none sm:border-0 sm:p-0 lg:max-w-[400px] lg:gap-s-xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Page heading inside the auth card. */
export function AuthHeading({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="flex flex-col gap-s-xs">
      <h1 className="font-headline text-headline-md text-light-on-surface sm:text-headline-lg">{title}</h1>
      {sub && <p className="font-body text-body-md text-light-on-surface-variant">{sub}</p>}
    </header>
  );
}

/** Bottom of the auth card: a link line plus Privacy and Terms. */
export function AuthFooter({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-s-sm border-t border-light-outline-variant pt-s-md text-center lg:gap-s-md">
      {children && <p className="font-body text-body-sm text-light-on-surface-variant lg:text-body-md">{children}</p>}
      <div className="flex items-center justify-center gap-s-lg">
        <Link href="/privacy" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary">Privacy</Link>
        <Link href="/terms" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary">Terms</Link>
      </div>
    </div>
  );
}

/** Stitch form styles shared by the auth pages. */
export const authInput =
  "w-full min-h-[44px] rounded-st border border-light-outline bg-light-surface px-s-lg py-s-sm font-body text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20";
export const authLabel = "font-label text-label-md text-light-on-surface";
export const authPrimary =
  "mt-s-xs inline-flex min-h-[44px] w-full items-center justify-center rounded-st bg-light-primary px-s-xl py-s-md font-label text-label-lg text-light-on-primary transition-colors duration-100 hover:bg-light-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple focus-visible:ring-offset-2 disabled:opacity-60 lg:mt-0";
export const authLink = "font-label text-label-md text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple rounded-st-sm";
