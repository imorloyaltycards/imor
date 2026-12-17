import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { effectiveStatus, trialDaysLeft } from "@/lib/store";
import { getOwner, isAdminEmail } from "@/lib/session";
import { logout } from "../actions";
import { Wordmark } from "@/components/Wordmark";
import { NavLinks } from "./NavLinks";

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const b = await requireBusiness();
  const o = await getOwner();
  const status = effectiveStatus(b);
  const daysLeft = trialDaysLeft(b);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-4">
            <Wordmark href="/portal" tagline={false} className="text-[34px]" />
            <span className="hidden text-ink-soft sm:inline">{b.name}</span>
          </div>
          <div className="flex items-center gap-2">
            {o && isAdminEmail(o.email) && (
              <Link href="/admin" className="rounded-xl px-3 py-2 text-sm text-ink-soft hover:bg-cream">
                Admin
              </Link>
            )}
            <form action={logout}>
              <button className="rounded-xl px-3 py-2 text-sm text-ink-soft hover:bg-cream">Log out</button>
            </form>
          </div>
        </div>
        <NavLinks />
      </header>

      {status === "trial" && (
        <div className="bg-soft px-5 py-2 text-center text-sm text-violet">
          Free trial: <span className="font-semibold">{daysLeft} days left</span>
        </div>
      )}
      {status === "restricted" && (
        <div className="bg-bad/10 px-5 py-2 text-center text-sm text-bad">
          Your plan is paused. Existing cards still work, but new customers can&apos;t join.
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
