import { requireBusiness } from "@/lib/owner";
import { CardEditor } from "./CardEditor";
import { nameStyleOf, stampIconOf } from "@/lib/design";

export const metadata = { title: "My card" };

export default async function CardPage({ searchParams }: PageProps<"/portal/card">) {
  const b = await requireBusiness();
  const welcome = (await searchParams).welcome === "1";
  return (
    <div>
      {welcome && <div className="mb-1 text-sm font-semibold uppercase tracking-[0.14em] text-violet">Step 2 of 2</div>}
      <h1 className="font-display text-3xl font-semibold">{welcome ? "Make it yours" : "My card"}</h1>
      <p className="mt-1 text-ink-soft">Pick colours, style your name, choose your stamps and reward. Changes show live.</p>
      <CardEditor
        initial={{
          name: b.name,
          logo_url: b.logo_url,
          brand_color: b.brand_color,
          accent_color: b.accent_color,
          reward_text: b.reward_text,
          mode: b.mode,
          stamps_required: b.stamps_required,
          points_required: b.points_required,
          points_per_visit: b.points_per_visit,
          max_stamps_per_day: b.max_stamps_per_day,
          stamp_gap_minutes: b.stamp_gap_minutes,
          welcome_stamps: b.welcome_stamps,
          welcome_points: b.welcome_points ?? 0,
          stamps_per_visit: b.stamps_per_visit ?? 1,
          name_style: nameStyleOf(b.name_style),
          stamp_icon: stampIconOf(b),
          kind: b.kind,
        }}
        welcome={welcome}
      />
    </div>
  );
}
