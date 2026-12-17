import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { login, signup } from "../actions";

export const metadata = { title: "Owner login" };

export default async function LoginPage({ searchParams }: PageProps<"/portal/login">) {
  const isSignup = (await searchParams).new === "1";
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <Link href="/" className="mb-10 font-display text-3xl font-semibold">
        iMor
      </Link>
      <h1 className="font-display text-3xl font-semibold">{isSignup ? "Start free" : "Welcome back"}</h1>
      <p className="mb-6 mt-1 text-ink-soft">{isSignup ? "30 days free. No card needed." : "Log in to your shop."}</p>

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
