import { nameStyleOf, stampIconOf } from "@/lib/design";
import type { Business } from "@/lib/store";

/** What the card designer starts from (My card and onboarding step 2). */
export function cardInit(b: Business) {
  return {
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
    approval_mode: (b.approval_mode === "staff" ? "staff" : "auto") as "auto" | "staff",
    qualify_kind: (b.qualify_kind === "item" || b.qualify_kind === "min_spend" ? b.qualify_kind : "any") as "any" | "item" | "min_spend",
    qualify_item: b.qualify_item ?? "",
    qualify_min_pence: b.qualify_min_pence ?? null,
  };
}
