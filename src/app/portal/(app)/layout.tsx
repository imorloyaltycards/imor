import { requireBusiness } from "@/lib/owner";
import { effectiveStatus } from "@/lib/store";
import { getOwner, isAdminEmail } from "@/lib/session";
import { one } from "@/lib/db";
import { logout } from "../actions";
import { PortalHeader } from "@/components/portal/PortalHeader";

/** Merchant portal frame from the approved Stitch screens: sticky header, content at 1200 / 768 / 390 px. */
export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const b = await requireBusiness();
  const o = await getOwner();
  const status = effectiveStatus(b);
  const owner = o ? await one<{ name: string }>("select name from owners where id = $1", [o.ownerId]) : null;
  const first = owner?.name.trim().split(/\s+/)[0];

  return (
    <div className="flex flex-1 flex-col bg-light-background font-body text-light-on-background">
      <PortalHeader ownerFirstName={first} isAdmin={!!o && isAdminEmail(o.email)} logout={logout} />
      {status === "restricted" && (
        <div role="status" className="border-b border-light-error/20 bg-light-error-container px-s-lg py-s-sm text-center font-body text-body-sm text-light-error">
          Your plan is paused. Existing cards still work, but new customers can&apos;t join.
        </div>
      )}
      <main className="mx-auto flex w-full flex-1 flex-col px-s-lg py-s-lg sm:max-w-[768px] sm:px-s-xl sm:py-s-xl lg:max-w-[1200px]">{children}</main>
    </div>
  );
}
