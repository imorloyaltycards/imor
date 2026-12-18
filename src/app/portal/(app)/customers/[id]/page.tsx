import { hasFeature } from "@/lib/plan";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness } from "@/lib/owner";
import { q } from "@/lib/db";
import { getCard } from "@/lib/store";
import { rewardLine, rewardSettings, type Reward } from "@/lib/rewards";
import { cancelTreatAction } from "../../../actions";
import { SendTreat } from "./SendTreat";

export const metadata = { title: "Customer" };

const SOURCE: Record<string, string> = { personal: "Treat", welcome_back: "We miss you", surprise: "Surprise", birthday: "Birthday" };

export default async function CustomerPage({ params }: PageProps<"/portal/customers/[id]">) {
  const { id } = await params;
  const b = await requireBusiness();
  const c = await getCard(id);
  if (!c || c.business_id !== b.id) notFound();
  const s = rewardSettings(b);
  const treats = await q<Reward & { cancel_note: string | null }>(
    "select * from rewards where card_id = $1 and business_id = $2 order by issued_at desc limit 20",
    [c.id, b.id],
  );
  const status = (r: Reward) =>
    r.state === "redeemed"
      ? "✓ Used"
      : r.state === "cancelled"
        ? "Withdrawn"
        : r.expires_at && new Date(r.expires_at) <= new Date()
          ? "Expired"
          : "Waiting";

  return (
    <div className="max-w-2xl">
      <Link href="/portal/customers" className="text-ink-soft underline underline-offset-4">
        ← Customers
      </Link>
      <div className="mt-4 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-soft font-display text-3xl font-semibold">{c.first_name.slice(0, 1)}</div>
        <div>
          <h1 className="font-display text-3xl font-semibold">{c.first_name}</h1>
          <p className="text-ink-soft">
            {c.total_visits} visits · {b.mode === "stamps" ? `${c.stamps} of ${b.stamps_required} stamps` : `${c.points} pts`}
            {c.wallet ? ` · ${c.wallet === "apple" ? "Apple" : "Google"} Wallet` : ""}
            {c.marketing_ok && c.email_verified ? " · happy to get emails" : ""}
          </p>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="label text-base">Send {c.first_name} a treat</h2>
        {!hasFeature(b, "treats") ? (
          <p className="panel text-ink-soft">Personal treats are part of Premium. Treats already sent can still be used.</p>
        ) : s.personal.enabled ? (
          <SendTreat cardId={c.id} name={c.first_name} presets={s.personal.presets} />
        ) : (
          <p className="panel text-ink-soft">
            Treats are switched off.{" "}
            <Link href="/portal/rewards" className="text-violet underline underline-offset-4">
              Switch them on
            </Link>
          </p>
        )}
      </section>

      {treats.length > 0 && (
        <section className="mt-8">
          <h2 className="label text-base">Treats</h2>
          <div className="overflow-hidden rounded-3xl border border-line bg-paper">
            {treats.map((r, i) => (
              <div key={r.id} className={`flex items-center gap-4 px-5 py-4 ${i ? "border-t border-line" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">🎁 {rewardLine(r)}</div>
                  <div className="text-sm text-ink-soft">
                    {SOURCE[r.source]} · {new Date(r.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {status(r)}
                  </div>
                </div>
                {status(r) === "Waiting" && (
                  <form action={cancelTreatAction.bind(null, r.id, c.id)}>
                    <button className="text-sm text-ink-soft underline underline-offset-4">Withdraw</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
