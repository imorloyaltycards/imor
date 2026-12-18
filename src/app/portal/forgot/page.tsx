import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "@/components/AuthShell";
import { forgotPasswordAction } from "../actions";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthShell>
      <h1 className="text-3xl font-semibold tracking-tight">Forgot your password?</h1>
      <p className="mb-6 mt-1 text-lg text-ink-soft">Type your email and we&apos;ll send you a link to choose a new one.</p>
      <ActionForm action={forgotPasswordAction} submit="Send me a link">
        <div>
          <label htmlFor="f-email" className="mb-1.5 block font-medium">
            Email address
          </label>
          <input id="f-email" name="email" type="email" required autoComplete="email" placeholder="you@business.co.uk" className="field" />
        </div>
      </ActionForm>
      <p className="mt-6 text-center">
        <Link href="/portal/login" className="font-semibold text-ink hover:underline">
          ← Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
