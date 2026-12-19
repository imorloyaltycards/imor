import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { AuthFooter, AuthHeading, AuthShell, authInput, authLabel, authLink, authPrimary } from "@/components/AuthShell";
import { PasswordField } from "@/components/PasswordField";
import { login, signup } from "../actions";
import { googleLoginEnabled } from "@/lib/google-login";

export async function generateMetadata({ searchParams }: PageProps<"/portal/login">) {
  return { title: (await searchParams).new === "1" ? "Create your business account" : "Business sign-in" };
}

function Field({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex w-full flex-col gap-s-xs">
      <span className={authLabel}>{label}</span>
      <input {...p} className={authInput} />
    </label>
  );
}

const formClass = "flex flex-col gap-s-md lg:gap-s-lg";

export default async function LoginPage({ searchParams }: PageProps<"/portal/login">) {
  const sp = await searchParams;
  const isSignup = sp.new === "1";
  const googleError = typeof sp.google === "string" ? GOOGLE_ERRORS[sp.google] : undefined;
  return (
    <AuthShell journey={isSignup ? "signup" : "signin"}>
      {isSignup ? (
        <AuthHeading title="Create your business account" sub="Swap your paper loyalty cards for digital ones. 30 days free, no card needed." />
      ) : (
        <AuthHeading title="Sign in to your business" sub="For businesses already using iMor." />
      )}
      {sp.reset === "1" && (
        <p className="rounded-st border border-light-outline-variant bg-light-surface-container-low px-s-lg py-s-sm font-body text-body-md text-light-on-surface">✓ Password changed. Sign in with your new one.</p>
      )}

      {googleLoginEnabled() && (
        <>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full redirect to Google, not a client navigation */}
          <a
            href="/portal/google"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-s-md rounded-st border border-light-outline-variant bg-light-surface px-s-lg py-s-sm text-light-on-surface transition-colors duration-100 hover:border-light-primary hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple focus-visible:ring-offset-2 lg:px-s-xl"
          >
            <GoogleG />
            <span className="font-label text-label-lg">Continue with Google</span>
          </a>
          {googleError && <p className="text-center font-body text-body-sm text-light-error">{googleError}</p>}
          <div className="flex items-center gap-s-md">
            <span className="h-px flex-1 bg-light-outline-variant" />
            <span className="font-body text-body-sm text-light-on-surface-variant">{isSignup ? "or sign up with email" : "or sign in with email"}</span>
            <span className="h-px flex-1 bg-light-outline-variant" />
          </div>
        </>
      )}

      {isSignup ? (
        <ActionForm action={signup} submit="Create my account" className={formClass} submitClass={authPrimary}>
          <Field label="Your name" name="name" required autoComplete="name" placeholder="Your full name" />
          <Field label="Email address" name="email" type="email" required autoComplete="email" inputMode="email" placeholder="owner@larkscafe.co.uk" />
          <PasswordField stitch autoComplete="new-password" minLength={8} hint="At least 8 characters." placeholder="Choose a password" />
        </ActionForm>
      ) : (
        <ActionForm action={login} submit="Sign in" className={formClass} submitClass={authPrimary}>
          <Field label="Email address" name="email" type="email" required autoComplete="email" inputMode="email" placeholder="owner@larkscafe.co.uk" />
          <PasswordField
            stitch
            placeholder="Enter your password"
            labelAside={
              <Link href="/portal/forgot" className={authLink}>
                Forgot password?
              </Link>
            }
          />
        </ActionForm>
      )}

      <AuthFooter>
        {isSignup ? (
          <>
            Already using iMor?{" "}
            <Link href="/portal/login" className="font-label text-label-md text-light-primary hover:underline lg:text-label-lg">
              Sign in
            </Link>
          </>
        ) : (
          <>
            <span className="lg:hidden">New to iMor?</span>
            <span className="hidden lg:inline">Don&apos;t have an account?</span>{" "}
            <Link href="/portal/login?new=1" className="font-label text-label-md text-light-primary hover:underline lg:text-label-lg">
              Start your free trial
            </Link>
          </>
        )}
      </AuthFooter>
    </AuthShell>
  );
}

const GOOGLE_ERRORS: Record<string, string> = {
  cancelled: "Google sign-in was cancelled. Please try again.",
  error: "Google sign-in didn't work. Please try again.",
  unverified: "That Google account's email isn't verified.",
  off: "Google sign-in isn't switched on yet.",
};

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
