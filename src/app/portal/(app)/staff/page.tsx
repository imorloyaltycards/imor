import { learnAppUrl } from "@/lib/url";
import { q } from "@/lib/db";
import { requireBusiness } from "@/lib/owner";
import { ActionForm } from "@/components/ActionForm";
import { addStaff, removeStaff } from "../../actions";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const b = await requireBusiness();
  const staff = await q<{ id: string; name: string; created_at: string }>(
    "select id, name, created_at from staff where business_id = $1 and active order by created_at",
    [b.id],
  );
  const appUrl = await learnAppUrl();

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div>
        <h1 className="font-display text-3xl font-semibold">Staff</h1>
        <p className="mt-1 text-lg text-ink-soft">Each person gets a 4-number PIN to stamp cards.</p>

        <div className="mt-6 flex flex-col gap-3">
          {staff.length === 0 && <div className="panel text-ink-soft">No staff yet. You can always stamp cards yourself.</div>}
          {staff.map((s) => (
            <div key={s.id} className="panel flex items-center justify-between py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-cream font-semibold">{s.name.slice(0, 1)}</div>
                <div className="text-lg font-medium">{s.name}</div>
              </div>
              <form action={removeStaff.bind(null, s.id)}>
                <button className="rounded-xl px-3 py-2 text-ink-soft hover:bg-cream">Remove</button>
              </form>
            </div>
          ))}
        </div>

        <div className="panel mt-6">
          <div className="text-sm text-ink-soft">Staff sign in here, on the shop phone or tablet:</div>
          <div className="mt-1 font-mono">
            {appUrl}/staff/{b.slug}
          </div>
        </div>
      </div>

      <div className="panel h-fit">
        <h2 className="font-display text-xl font-semibold">Add someone</h2>
        <ActionForm action={addStaff} submit="Add" className="mt-4 flex flex-col gap-4">
          <input name="name" required placeholder="Name" className="field" />
          <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="4-number PIN" className="field tracking-[0.4em]" />
        </ActionForm>
      </div>
    </div>
  );
}
