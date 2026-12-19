import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { AuthFooter, AuthHeading, AuthShell, authPrimary } from "@/components/AuthShell";
import { PasswordField } from "@/components/PasswordField";
import { resetPasswordAction } from "../actions";

export const metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPage({ searchParams }: PageProps<"/portal/reset">) {
  const t = (await searchParams).t;
  const token = typeof t === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(t) ? t : null;
  return (
    <AuthShell>
      <AuthHeading title="Choose a new password" sub={token ? undefined : "This link doesn't work or has expired."} />
      {token ? (
        <ActionForm action={resetPasswordAction.bind(null, token)} submit="Save new password" className="flex flex-col gap-s-md lg:gap-s-lg" submitClass={authPrimary}>
          <PasswordField stitch label="New password" autoComplete="new-password" minLength={8} hint="At least 8 characters." />
        </ActionForm>
      ) : (
        <Link href="/portal/forgot" className={authPrimary}>
          Get a new link
        </Link>
      )}
      <AuthFooter>
        <Link href="/portal/login" className="font-label text-label-md text-light-primary hover:underline lg:text-label-lg">
          ← Back to sign in
        </Link>
      </AuthFooter>
    </AuthShell>
  );
}
