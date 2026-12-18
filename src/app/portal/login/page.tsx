import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { ActionForm } from "@/components/ActionForm";
import { login, signup } from "../actions";
import { googleLoginEnabled } from "@/lib/google-login";

export const metadata = { title: "Owner login" };

export default async function LoginPage({ searchParams }: PageProps<"/portal/login">) {
  const sp = await searchParams;
  const isSignup = sp.new === "1";
  const googleError = typeof sp.google === "string" ? GOOGLE_ERRORS[sp.google] : undefined;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <Wordmark className="mb-10 text-[44px]" />
      <h1 className="font-display text-3xl font-semibold">{isSignup ? "Start free" : "Welcome back"}</h1>
      <p className="mb-6 mt-1 text-ink-soft">{isSignup ? "30 days free. No card needed." : "Log in to your shop."}</p>

      {googleLoginEnabled() && (
        <>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full redirect to Google, not a client navigation */}
          <a href="/portal/google" className="btn flex w-full items-center justify-center gap-3 border-2 border-line bg-white py-3.5 text-lg font-medium text-ink shadow-sm hover:bg-paper">
            <GoogleG />
            Continue with Google
          </a>
          {googleError && <p className="mt-3 text-center text-bad">{googleError}</p>}
          <div className="my-6 flex items-center gap-3 text-sm text-ink-soft">
            <span className="h-px flex-1 bg-line" /> or use email <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      {isSignup ? (
        <ActionForm action={signup} submit="Create my account">
          <input name="name" required placeholder="Your name" autoComplete="name" className="field" />
          <input name="email" type="email" required placeholder="Email" autoComplete="email" className="field" />
          <input name="password" type="password" required minLength={8} placeholder="Password (8+ characters)" autoComplete="new-password" className="field" />
        </ActionForm>
      ) : (
        <ActionForm action={login} submit="Log in">
          <input name="email" type="email" required placeholder="Email" autoComplete="email" className="field" />
          <input name="password" type="password" required placeholder="Password" autoComplete="current-password" className="field" />
        </ActionForm>
      )}

      <p className="mt-6 text-center text-ink-soft">
        {isSignup ? (
          <>
            Already have an account?{" "}
            <Link href="/portal/login" className="font-medium text-ink underline underline-offset-4">
              Log in
            </Link>
          </>
        ) : (
          <>
            New to iMor?{" "}
            <Link href="/portal/login?new=1" className="font-medium text-ink underline underline-offset-4">
              Start free
            </Link>
          </>
        )}
      </p>
    </main>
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
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
