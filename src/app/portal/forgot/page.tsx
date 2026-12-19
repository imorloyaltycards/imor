import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { AuthFooter, AuthHeading, AuthShell, authInput, authLabel, authPrimary } from "@/components/AuthShell";
import { forgotPasswordAction } from "../actions";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthShell>
      <AuthHeading title="Forgot your password?" sub="Type your email and we'll send you a link to choose a new one." />
      <ActionForm action={forgotPasswordAction} submit="Send me a link" className="flex flex-col gap-s-md lg:gap-s-lg" submitClass={authPrimary}>
        <label className="flex w-full flex-col gap-s-xs">
          <span className={authLabel}>Email address</span>
          <input name="email" type="email" required autoComplete="email" inputMode="email" placeholder="owner@larkscafe.co.uk" className={authInput} />
        </label>
      </ActionForm>
      <AuthFooter>
        <Link href="/portal/login" className="font-label text-label-md text-light-primary hover:underline lg:text-label-lg">
          ← Back to sign in
        </Link>
      </AuthFooter>
    </AuthShell>
  );
}
