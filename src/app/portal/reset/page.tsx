import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "@/components/AuthShell";
import { PasswordField } from "@/components/PasswordField";
import { resetPasswordAction } from "../actions";

export const metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPage({ searchParams }: PageProps<"/portal/reset">) {
  const t = (await searchParams).t;
  const token = typeof t === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(t) ? t : null;
  return (
    <AuthShell>
      <h1 className="text-3xl font-semibold tracking-tight">Choose a new password</h1>
      {token ? (
        <div className="mt-6">
          <ActionForm action={resetPasswordAction.bind(null, token)} submit="Save new password">
            <PasswordField label="New password" autoComplete="new-password" minLength={8} hint="At least 8 characters." />
          </ActionForm>
        </div>
      ) : (
        <p className="mt-4 text-lg text-ink-soft">
          This link doesn&apos;t work.{" "}
          <Link href="/portal/forgot" className="font-semibold text-violet hover:underline">
            Get a new one
          </Link>
        </p>
      )}
    </AuthShell>
  );
}
