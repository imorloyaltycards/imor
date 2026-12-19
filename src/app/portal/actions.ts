"use server";

import { learnAppUrl } from "@/lib/url";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, q } from "@/lib/db";
import { checkSecret, hashSecret } from "@/lib/crypto";
import { clearOwner, setOwnerSession } from "@/lib/session";
import { requireBusiness, requireOwner } from "@/lib/owner";
import { changeRules, getBusiness, previewRuleChange, rulesOf, uniqueSlug } from "@/lib/store";
import { defaultApproval, KINDS, THEMES, type Kind } from "@/lib/presets";
import { onBusinessChanged, onCardChanged } from "@/lib/wallet";
import { hasFeature } from "@/lib/plan";

type FormState = { error?: string; ok?: string };

// ---------- Sign up / log in ----------

export async function signup(_p: FormState, fd: FormData): Promise<FormState> {
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { error: "Please fill in your name and email." };
  if (password.length < 8)
    return { error: "Password needs at least 8 characters." };
  if (await one("select 1 from owners where email = $1", [email]))
    return { error: "That email already has an account. Log in instead." };
  const [o] = await q<{ id: string }>(
    "insert into owners (email, name, password_hash) values ($1,$2,$3) returning id",
    [email, name, hashSecret(password)],
  );
  await setOwnerSession({ ownerId: o.id, businessId: null, email, via: "password" });
  redirect("/portal/setup");
}

export async function login(_p: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(fd.get("password") ?? "");
  const o = await one<{
    id: string;
    business_id: string | null;
    password_hash: string;
  }>("select id, business_id, password_hash from owners where email = $1", [
    email,
  ]);
  if (!o || !checkSecret(password, o.password_hash)) {
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Email or password is wrong." };
  }
  await setOwnerSession({ ownerId: o.id, businessId: o.business_id, email, via: "password" });
  redirect("/portal");
}

export async function logout() {
  await clearOwner();
  redirect("/portal/login");
}

// ---------- First-time setup ----------

export async function createBusiness(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const o = await requireOwner();
  if (o.businessId) redirect("/portal");
  const name = String(fd.get("business_name") ?? "")
    .trim()
    .slice(0, 60);
  const rawKind = String(fd.get("kind") ?? "");
  if (!name) return { error: "What's your business called?" };
  if (!(rawKind in KINDS))
    return { error: "Pick the type of business you run." };
  const kind = rawKind as Kind;
  const preset = KINDS[kind];
  const theme = THEMES.find((t) => t.id === preset.theme)!;
  const slug = await uniqueSlug(name);
  const [b] = await q<{ id: string }>(
    `insert into businesses (slug, name, kind, brand_color, accent_color, reward_text, stamps_required, max_stamps_per_day, stamp_gap_minutes, approval_mode)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [
      slug,
      name,
      kind,
      theme.brand,
      theme.accent,
      preset.reward,
      preset.stamps,
      preset.perDay,
      preset.gap,
      defaultApproval(kind),
    ],
  );
  await q("update owners set business_id = $2 where id = $1", [
    o.ownerId,
    b.id,
  ]);
  await setOwnerSession({
    ownerId: o.ownerId,
    businessId: b.id,
    email: o.email,
    via: o.via,
  });
  redirect("/portal/setup/card");
}

// ---------- Card design + rules ----------

const hex = (v: FormDataEntryValue | null, fallback: string) => {
  const s = String(v ?? "");
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
};
const int = (
  v: FormDataEntryValue | null,
  min: number,
  max: number,
  fallback: number,
) => {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export type ConversionPreview = {
  cards: number;
  unlocks: number;
  samples: { name: string; before: string; after: string }[];
  from: string;
  to: string;
};
export type SaveCardState = FormState & { confirm?: ConversionPreview };

export async function saveCard(
  _p: SaveCardState,
  fd: FormData,
): Promise<SaveCardState> {
  const b = await requireBusiness();

  // Switching stamps <-> points on a card people already use: show what happens and ask first.
  const wantMode = fd.get("mode") === "points" ? "points" : "stamps";
  if (wantMode !== b.mode && fd.get("confirm_convert") !== "1") {
    const nextRules = {
      ...rulesOf(b),
      mode: wantMode as "stamps" | "points",
      stamps_required: int(fd.get("stamps_required"), 2, 50, b.stamps_required),
      stamps_per_visit: int(fd.get("stamps_per_visit"), 1, 10, b.stamps_per_visit ?? 1),
      points_per_visit: int(fd.get("points_per_visit"), 1, 1000, b.points_per_visit),
      points_required: int(fd.get("points_required"), 1, 100000, b.points_required),
    };
    const preview = await previewRuleChange(b, nextRules);
    if (preview.cards > 0) return { confirm: preview };
  }

  // What earns a stamp + approval mode (the designer sends these; other forms may not).
  let qualify: { kind: string; item: string | null; pence: number | null } | null = null;
  if (fd.has("qualify_kind")) {
    const kind = String(fd.get("qualify_kind"));
    if (!["any", "item", "min_spend"].includes(kind)) return { error: "Pick what earns a stamp." };
    const item = String(fd.get("qualify_item") ?? "").trim().slice(0, 60);
    const raw = String(fd.get("qualify_min") ?? "").trim().replace(/^£/, "");
    const pence = raw ? Math.round(parseFloat(raw) * 100) : null;
    if (raw && (!Number.isFinite(pence) || pence! < 50 || pence! > 100_000))
      return { error: "Enter a minimum spend between £0.50 and £1,000, or leave it empty." };
    if (kind === "min_spend" && !pence) return { error: "Say which product or service counts, or a minimum spend." };
    qualify = kind === "any" ? { kind, item: null, pence: null } : { kind, item: kind === "item" ? item : null, pence };
  }
  const approval = fd.has("approval_mode") ? (fd.get("approval_mode") === "staff" ? "staff" : "auto") : null;

  const name =
    String(fd.get("name") ?? "")
      .trim()
      .slice(0, 60) || b.name;
  const reward =
    String(fd.get("reward_text") ?? "")
      .trim()
      .slice(0, 60) || b.reward_text;
  const brand = hex(fd.get("brand_color"), b.brand_color);
  const accent = hex(fd.get("accent_color"), b.accent_color);
  const welcome = int(fd.get("welcome_stamps"), 0, 50, b.welcome_stamps);
  const welcomePoints = int(fd.get("welcome_points"), 0, 100000, b.welcome_points ?? 0);

  // Logo upload (stored in the database; served from /api/logo/<id>)
  let logoUrl = b.logo_url;
  const logo = fd.get("logo");
  if (logo && typeof logo !== "string" && logo.size > 0) {
    if (logo.size > 1_000_000)
      return { error: "Logo is too big. Please use one under 1 MB." };
    if (!/^image\/(png|jpeg|webp)$/.test(logo.type))
      return { error: "Logo must be a PNG or JPG." };
    const data = Buffer.from(await logo.arrayBuffer()).toString("base64");
    await q(
      `insert into business_logos (business_id, mime, data_b64) values ($1,$2,$3)
       on conflict (business_id) do update set mime = excluded.mime, data_b64 = excluded.data_b64, updated_at = now()`,
      [b.id, logo.type, data],
    );
    logoUrl = `${await learnAppUrl()}/api/logo/${b.id}?v=${Date.now().toString(36)}`;
  }
  if (fd.get("remove_logo") === "1") {
    await q("delete from business_logos where business_id = $1", [b.id]);
    logoUrl = null;
  }

  // Card designer
  const { nameStyleOf, STAMP_ICONS } = await import("@/lib/design");
  const nameStyle = nameStyleOf({
    font: String(fd.get("name_font") ?? ""),
    size: String(fd.get("name_size") ?? ""),
    color: String(fd.get("name_color") ?? "") || null,
    spacing: String(fd.get("name_spacing") ?? ""),
  });
  const iconRaw = String(fd.get("stamp_icon") ?? "");
  const stampIcon = STAMP_ICONS.some((s) => s.id === iconRaw)
    ? iconRaw
    : b.stamp_icon;

  await q(
    `update businesses set name=$2, reward_text=$3, brand_color=$4, accent_color=$5, welcome_stamps=$6, logo_url=$7,
       name_style=($8::text)::jsonb, stamp_icon=$9, welcome_points=$10, design_version = design_version + 1 where id=$1`,
    [
      b.id,
      name,
      reward,
      brand,
      accent,
      welcome,
      logoUrl,
      JSON.stringify(nameStyle),
      stampIcon,
      welcomePoints,
    ],
  );

  if (qualify)
    await q("update businesses set qualify_kind = $2, qualify_item = $3, qualify_min_pence = $4 where id = $1", [b.id, qualify.kind, qualify.item, qualify.pence]);
  if (approval) await q("update businesses set approval_mode = $2 where id = $1", [b.id, approval]);

  // Rules: re-applied to every card without taking anything away.
  const mode = fd.get("mode") === "points" ? "points" : "stamps";
  const next = {
    mode: mode as "stamps" | "points",
    stamps_required: int(fd.get("stamps_required"), 2, 50, b.stamps_required),
    stamps_per_visit: int(fd.get("stamps_per_visit"), 1, 10, b.stamps_per_visit ?? 1),
    points_per_visit: int(
      fd.get("points_per_visit"),
      1,
      1000,
      b.points_per_visit,
    ),
    points_required: int(
      fd.get("points_required"),
      1,
      100000,
      b.points_required,
    ),
    max_stamps_per_day: int(
      fd.get("max_stamps_per_day"),
      0,
      20,
      b.max_stamps_per_day,
    ),
    stamp_gap_minutes: int(
      fd.get("stamp_gap_minutes"),
      0,
      240,
      b.stamp_gap_minutes,
    ),
  };
  const fresh = (await getBusiness(b.id))!;
  const moved = await changeRules(fresh, next);
  await onBusinessChanged((await getBusiness(b.id))!);

  revalidatePath("/portal", "layout");
  return {
    ok:
      moved > 0
        ? `Saved. ${moved} customer cards updated, nobody lost anything.`
        : "Saved.",
  };
}

// ---------- Staff ----------

export async function addStaff(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const name = String(fd.get("name") ?? "")
    .trim()
    .slice(0, 30);
  const pin = String(fd.get("pin") ?? "");
  if (!name) return { error: "Add a name." };
  if (!/^\d{4}$/.test(pin)) return { error: "PIN must be 4 numbers." };
  const others = await q<{ pin_hash: string }>(
    "select pin_hash from staff where business_id = $1 and active",
    [b.id],
  );
  if (others.some((s) => checkSecret(pin, s.pin_hash)))
    return { error: "Someone already uses that PIN. Pick another." };
  await q("insert into staff (business_id, name, pin_hash) values ($1,$2,$3)", [
    b.id,
    name,
    hashSecret(pin),
  ]);
  revalidatePath("/portal/staff");
  return { ok: `${name} added.` };
}

/** "Has left": their PIN stops working at once and their till session ends. Their name stays on past stamps. */
export async function removeStaff(staffId: string) {
  const b = await requireBusiness();
  await q(
    "update staff set active = false where id = $1 and business_id = $2",
    [staffId, b.id],
  );
  revalidatePath("/portal/staff");
}

/** Bring someone back with a new PIN (their old one may have been taken by someone else since). */
export async function reactivateStaff(staffId: string, fd: FormData) {
  const b = await requireBusiness();
  const pin = String(fd.get("pin") ?? "");
  if (!/^\d{4}$/.test(pin)) redirect("/portal/staff?e=pin4");
  const others = await q<{ pin_hash: string }>(
    "select pin_hash from staff where business_id = $1 and active",
    [b.id],
  );
  if (others.some((o) => checkSecret(pin, o.pin_hash)))
    redirect("/portal/staff?e=pintaken");
  await q(
    "update staff set active = true, pin_hash = $3 where id = $1 and business_id = $2",
    [staffId, b.id, hashSecret(pin)],
  );
  revalidatePath("/portal/staff");
}

// ---------- We miss you ----------

export async function winbackAction(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { sendCampaign } = await import("@/lib/messages");
  const ids = String(fd.get("card_ids") ?? "")
    .split(",")
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  const message = String(fd.get("message") ?? "")
    .trim()
    .slice(0, 300);
  const kind = String(fd.get("offer") ?? "none");
  const itemText = String(fd.get("offer_text") ?? "")
    .trim()
    .slice(0, 40);
  const days = int(fd.get("days"), 1, 60, 14);
  if (!ids.length) return { error: "Pick at least one customer." };
  if (!message) return { error: "Write a short message." };
  if (kind === "item" && !itemText)
    return { error: "What's the offer? For example: Free cake." };
  const offer =
    kind === "bonus"
      ? { kind: "bonus" as const }
      : kind === "item"
        ? { kind: "item" as const, text: itemText }
        : { kind: "none" as const };
  // We miss you is a personal reminder, so it may use the lock-screen alert on iPhone.
  const r = await sendCampaign(b, {
    kind: "winback",
    audience: "absence",
    cardIds: ids,
    message,
    alert: true,
    offer,
    offerDays: days,
  });
  revalidatePath("/portal/winback");
  if (!r.sent)
    return {
      error:
        "Nobody to send to: they were all messaged recently or turned messages off.",
    };
  return {
    ok: `Sent to ${r.sent} ${r.sent === 1 ? "customer" : "customers"}${r.skipped ? ` (${r.skipped} skipped: messaged recently or turned messages off)` : ""}.`,
  };
}

// ---------- Send a message (Customers) ----------

export async function messageAction(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { sendCampaign, scheduleCampaign } = await import("@/lib/messages");
  const { isAudience, MESSAGE_MAX } = await import("@/lib/message-rules");
  const audience = String(fd.get("audience") ?? "");
  if (!isAudience(audience)) return { error: "Pick who it's for." };
  const ids = [
    ...new Set(
      String(fd.get("card_ids") ?? "")
        .split(",")
        .filter((s) => /^[0-9a-f-]{36}$/i.test(s)),
    ),
  ];
  const message = String(fd.get("message") ?? "")
    .trim()
    .slice(0, MESSAGE_MAX);
  if (!ids.length) return { error: "Pick at least one customer." };
  if (!message) return { error: "Write a short message." };
  const group = audience !== "one" || ids.length > 1;
  if (audience === "one" && ids.length > 1)
    return { error: "Pick just one customer, or choose a group." };
  if (group && !hasFeature(b, "broadcasts"))
    return {
      error:
        "Messages to groups are part of Premium. You can still message one customer.",
    };
  // Apple: lock-screen alerts aren't for marketing, so group messages update iPhone cards quietly.
  const input = {
    kind: "message" as const,
    audience,
    cardIds: ids,
    message,
    alert: !group,
  };
  if (String(fd.get("when")) === "later") {
    if (!hasFeature(b, "scheduled_messages"))
      return { error: "Scheduling is part of Premium." };
    const date = String(fd.get("date") ?? "");
    const time = String(fd.get("time") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
      return { error: "Pick a day and a time." };
    const at = await one<{ at: Date; ok: boolean }>(
      `select ($1::date + $2::time) at time zone 'Europe/London' as at,
              ($1::date + $2::time) at time zone 'Europe/London' between now() + interval '5 minutes' and now() + interval '60 days' as ok`,
      [date, time],
    );
    if (!at?.ok)
      return { error: "Pick a time at least 5 minutes from now, within 60 days." };
    await scheduleCampaign(b, input, new Date(at.at));
    revalidatePath("/portal/customers/message");
    return {
      ok: `Scheduled for ${new Date(at.at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}. Limits are checked again when it goes.`,
    };
  }
  const r = await sendCampaign(b, input);
  revalidatePath("/portal/customers/message");
  if (!r.sent)
    return {
      error:
        "Nobody to send to: they were messaged recently or turned messages off.",
    };
  return {
    ok: `Sent to ${r.sent} ${r.sent === 1 ? "customer" : "customers"}${r.skipped ? ` (${r.skipped} skipped: messaged recently or turned messages off)` : ""}.`,
  };
}

export async function cancelScheduledAction(fd: FormData) {
  const b = await requireBusiness();
  const { cancelScheduled } = await import("@/lib/messages");
  await cancelScheduled(b.id, String(fd.get("id") ?? ""));
  revalidatePath("/portal/customers/message");
}

// ---------- Treats (rewards) ----------

export async function saveRewardsAction(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { rewardSettings, saveRewardSettings } = await import("@/lib/rewards");
  const s = rewardSettings(b);
  const presets = fd
    .getAll("preset")
    .map((v) => String(v).trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 12);
  s.personal = {
    enabled: fd.get("personal_enabled") === "1",
    staffCanSend: fd.get("staff_can_send") === "1",
    presets: [...new Set(presets)],
  };
  if (s.personal.enabled && !s.personal.presets.length)
    return { error: "Add at least one treat to the list." };
  if (s.personal.enabled && !hasFeature(b, "treats"))
    return { error: "Treats are part of Premium." };
  await saveRewardSettings(b.id, s);
  revalidatePath("/portal", "layout");
  return { ok: "Saved." };
}

export async function ownerSendTreatAction(
  cardId: string,
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { issueReward, rewardSettings } = await import("@/lib/rewards");
  const { notifyCustomer } = await import("@/lib/notify");
  const { getCard } = await import("@/lib/store");
  if (!hasFeature(b, "treats")) return { error: "Treats are part of Premium." };
  if (!rewardSettings(b).personal.enabled)
    return { error: "Switch on treats first (Rewards tab)." };
  const title = String(fd.get("title") ?? "")
    .trim()
    .slice(0, 60);
  const message = String(fd.get("message") ?? "")
    .trim()
    .slice(0, 300);
  const daysRaw = String(fd.get("days") ?? "30");
  const days = daysRaw === "none" ? null : int(daysRaw, 1, 365, 30);
  const key = String(fd.get("idem") ?? "");
  if (!title) return { error: "Pick a treat or type one." };
  if (!/^[\w-]{8,64}$/.test(key)) return { error: "Please try again." };
  const r = await issueReward(
    b,
    {
      cardId,
      source: "personal",
      title,
      message,
      expiresInDays: days,
      idemKey: `owner:${key}`,
    },
    { staffId: null, owner: true },
  );
  if (!r) return { error: "Customer not found." };
  const c = (await getCard(cardId))!;
  const d = await notifyCustomer(
    b,
    c,
    message || `A treat from ${b.name}: ${title}`,
    r,
  );
  revalidatePath(`/portal/customers/${cardId}`);
  const where =
    d.wallet === "apple"
      ? "their Apple Wallet card"
      : d.wallet === "google"
        ? "their Google Wallet card"
        : "their card page";
  return {
    ok: `${title} sent. It's on ${where}${d.email ? " and in their email" : ""}.`,
  };
}

export async function cancelTreatAction(rewardId: string, cardId: string) {
  const b = await requireBusiness();
  const { cancelReward } = await import("@/lib/rewards");
  const { getCard } = await import("@/lib/store");
  const r = await cancelReward(b, rewardId, "Withdrawn by owner");
  if (r) await onCardChanged(b, (await getCard(cardId))!);
  revalidatePath(`/portal/customers/${cardId}`);
}

// ---------- Owner reversals and alerts (Staff section) ----------

/** Owner reverses a stamp or reward from the last 30 days, with a reason. Kept on record. */
export async function ownerReverseAction(
  eventId: string,
  cardId: string,
  fd: FormData,
) {
  const b = await requireBusiness();
  const { undo } = await import("@/lib/store");
  const reason = String(fd.get("reason") ?? "").trim() || "Reversed by owner";
  await undo(b, eventId, { staffId: null, owner: true, reason });
  revalidatePath(`/portal/customers/${cardId}`);
  revalidatePath("/portal/staff");
}

export async function dismissAlertAction(alertId: string) {
  const b = await requireBusiness();
  const { dismissAlert } = await import("@/lib/alerts");
  await dismissAlert(b.id, alertId);
  revalidatePath("/portal/staff");
}

export async function saveSurpriseAction(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { rewardSettings, saveRewardSettings } = await import("@/lib/rewards");
  const s = rewardSettings(b);
  const n = (k: string, d: number) =>
    parseInt(String(fd.get(k) ?? ""), 10) || d;
  s.surprise = {
    enabled: fd.get("enabled") === "1",
    minVisits: n("minVisits", 10),
    chancePct: n("chancePct", 10),
    cooldownDays: n("cooldownDays", 60),
    monthlyCap: n("monthlyCap", 10),
  };
  if (s.surprise.enabled && !hasFeature(b, "surprise"))
    return { error: "Surprise rewards are part of Premium." };
  await saveRewardSettings(b.id, s);
  revalidatePath("/portal", "layout");
  return { ok: "Saved." };
}

export async function saveReferralAction(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { rewardSettings, saveRewardSettings } = await import("@/lib/rewards");
  const s = rewardSettings(b);
  const n = (k: string, d: number) =>
    parseInt(String(fd.get(k) ?? ""), 10) || d;
  const reward = String(fd.get("reward") ?? "")
    .trim()
    .slice(0, 40);
  if (!reward) return { error: "Type the reward." };
  s.referral = {
    enabled: fd.get("enabled") === "1",
    reward,
    visitsRequired: Math.min(20, Math.max(1, n("visitsRequired", 5))),
    whoGets: fd.get("whoGets") === "both" ? "both" : "referrer",
    approval: fd.get("approval") === "manual" ? "manual" : "auto",
    monthlyCap: Math.min(20, Math.max(1, n("monthlyCap", 3))),
  };
  if (s.referral.enabled && !hasFeature(b, "referrals"))
    return { error: "Refer a friend is part of Premium." };
  await saveRewardSettings(b.id, s);
  revalidatePath("/portal", "layout");
  return { ok: "Saved." };
}

export async function decideReferralAction(friendId: string, approve: boolean) {
  const b = await requireBusiness();
  const { decideReferral } = await import("@/lib/referral");
  const { notifyCustomer } = await import("@/lib/notify");
  const { getCard } = await import("@/lib/store");
  const o = await decideReferral(b, friendId, approve);
  if (o) {
    const friend = (await getCard(friendId))!;
    await notifyCustomer(
      b,
      o.referrer,
      `Thanks for recommending us to ${friend.first_name}! 🎁`,
      o.referrerReward,
    );
    if (o.friendReward)
      await notifyCustomer(
        b,
        friend,
        `Thanks for being a regular! 🎁`,
        o.friendReward,
      );
  }
  revalidatePath("/portal/rewards");
}

export async function saveOccasionAction(
  which: "secondVisit" | "birthday",
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const b = await requireBusiness();
  const { rewardSettings, saveRewardSettings } = await import("@/lib/rewards");
  const s = rewardSettings(b);
  const enabled = fd.get("enabled") === "1";
  const reward = String(fd.get("reward") ?? "")
    .trim()
    .slice(0, 40);
  const days = parseInt(String(fd.get("days") ?? ""), 10);
  if (enabled && !reward) return { error: "Type the treat." };
  if (which === "secondVisit") {
    if (enabled && !hasFeature(b, "second_visit"))
      return { error: "Not on your plan." };
    s.secondVisit = {
      enabled,
      reward: reward || s.secondVisit.reward,
      days: [3, 7, 14].includes(days) ? days : 7,
    };
  } else {
    if (enabled && !hasFeature(b, "birthday"))
      return { error: "Birthday treats are part of Premium." };
    s.birthday = {
      enabled,
      reward: reward || s.birthday.reward,
      validDays: [7, 14, 30].includes(days) ? days : 14,
    };
  }
  await saveRewardSettings(b.id, s);
  revalidatePath("/portal", "layout");
  return { ok: "Saved." };
}

/** Owner corrects a customer's birthday (customers can only set it once). Kept on record with the reason. */
export async function correctBirthdayAction(cardId: string, fd: FormData) {
  const b = await requireBusiness();
  const { validBirthday } = await import("@/lib/occasions");
  const day = Number(fd.get("day"));
  const month = Number(fd.get("month"));
  const reason =
    String(fd.get("reason") ?? "")
      .trim()
      .slice(0, 200) || "Corrected by owner";
  const clear = fd.get("clear") === "1";
  if (!clear && !validBirthday(day, month)) return;
  const [c] = await q<{
    birthday_day: number | null;
    birthday_month: number | null;
  }>(
    "select birthday_day, birthday_month from cards where id = $1 and business_id = $2",
    [cardId, b.id],
  );
  if (!c) return;
  // A corrected birthday counts from now, so it can't unlock a treat for a birthday that just passed.
  await q(
    "update cards set birthday_day = $2, birthday_month = $3, birthday_set_at = now(), birthday_prompt_done = true where id = $1",
    [cardId, clear ? null : day, clear ? null : month],
  );
  await q(
    "insert into card_changes (card_id, field, old_value, new_value, reason) values ($1,'birthday',$2,$3,$4)",
    [
      cardId,
      c.birthday_day ? `${c.birthday_day}/${c.birthday_month}` : null,
      clear ? null : `${day}/${month}`,
      reason,
    ],
  );
  revalidatePath(`/portal/customers/${cardId}`);
}

// ---------- Forgot password ----------

const tokenHash = async (t: string) =>
  (await import("node:crypto")).createHash("sha256").update(t).digest("hex");

/** Always says the same thing, so nobody can find out which emails have an account. Links last 1 hour. */
export async function forgotPasswordAction(
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const email = String(fd.get("email") ?? "")
    .trim()
    .toLowerCase();
  const done = {
    ok: "If that email has an iMor account, we've sent a link. Check your inbox (and spam).",
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { error: "Please check the email address." };
  const o = await one<{ id: string; name: string }>(
    "select id, name from owners where email = $1",
    [email],
  );
  if (!o) return done;
  const recent = await one<{ n: number }>(
    "select count(*)::int as n from password_resets where owner_id = $1 and created_at > now() - interval '1 hour'",
    [o.id],
  );
  if ((recent?.n ?? 0) >= 3) return done;
  const crypto = await import("node:crypto");
  const token = crypto.randomBytes(32).toString("base64url");
  await q(
    "insert into password_resets (owner_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')",
    [o.id, await tokenHash(token)],
  );
  const { sendEmail } = await import("@/lib/email");
  const { resetEmail } = await import("@/lib/security-emails");
  const appUrl = await learnAppUrl();
  const m = resetEmail({
    appUrl,
    firstName: o.name,
    url: `${appUrl}/portal/reset?t=${token}`,
    minutes: 60,
  });
  try {
    await sendEmail(email, m.subject, m.text, { html: m.html });
  } catch (e) {
    console.error("[email] reset email failed:", e);
    return {
      error:
        "We couldn't send the email just now. Please try again in a minute.",
    };
  }
  return done;
}

export async function resetPasswordAction(
  token: string,
  _p: FormState,
  fd: FormData,
): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const r = await one<{ owner_id: string }>(
    `update password_resets set used_at = now()
      where token_hash = $1 and used_at is null and expires_at > now() returning owner_id`,
    [await tokenHash(token)],
  );
  if (!r)
    return {
      error: "This link has expired or was already used. Ask for a new one.",
    };
  await q("update owners set password_hash = $2 where id = $1", [
    r.owner_id,
    hashSecret(password),
  ]);
  // Any other unused links for this account stop working too.
  await q(
    "update password_resets set used_at = now() where owner_id = $1 and used_at is null",
    [r.owner_id],
  );
  redirect("/portal/login?reset=1");
}

// ---------- Business settings (A1) ----------

const ymd = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

export async function saveOpeningDaysAction(_p: FormState, fd: FormData): Promise<FormState> {
  const b = await requireBusiness();
  let mask = 0;
  for (let i = 0; i < 7; i++) if (fd.get(`d${i}`) === "1") mask |= 1 << i;
  if (!mask) return { error: "Tick at least one day you're open." };
  await q("update businesses set open_days = $2 where id = $1", [b.id, mask]);
  revalidatePath("/portal/settings");
  return { ok: "Opening days saved." };
}

export async function addClosureAction(_p: FormState, fd: FormData): Promise<FormState> {
  const b = await requireBusiness();
  const { addClosure } = await import("@/lib/settings");
  const start = ymd(fd.get("start"));
  const end = ymd(fd.get("end")) ?? start;
  if (!start || !end) return { error: "Pick the first day you're closed." };
  if (end < start) return { error: "The last day can't be before the first day." };
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  if (days > 366) return { error: "A closure can be at most a year long." };
  const note = String(fd.get("note") ?? "").trim().slice(0, 80) || null;
  await addClosure(b.id, start, end, note);
  revalidatePath("/portal/settings");
  return { ok: "Closure added." };
}

export async function removeClosureAction(fd: FormData) {
  const b = await requireBusiness();
  const { removeClosure } = await import("@/lib/settings");
  await removeClosure(b.id, String(fd.get("id") ?? ""));
  revalidatePath("/portal/settings");
}

export async function saveQualifyingAction(_p: FormState, fd: FormData): Promise<FormState> {
  const b = await requireBusiness();
  const kind = String(fd.get("qualify_kind") ?? "any");
  if (!["any", "item", "min_spend"].includes(kind)) return { error: "Pick what counts as a purchase." };
  const item = String(fd.get("qualify_item") ?? "").trim().slice(0, 60);
  const pounds = String(fd.get("qualify_min") ?? "").trim().replace(/^£/, "");
  const pence = pounds ? Math.round(parseFloat(pounds) * 100) : NaN;
  if (kind === "item" && !item) return { error: "Say which product or service counts, e.g. Hot drinks." };
  if (kind === "min_spend" && (!Number.isFinite(pence) || pence < 50 || pence > 100_000))
    return { error: "Enter a minimum spend between £0.50 and £1,000." };
  const terms = String(fd.get("programme_terms") ?? "").trim().slice(0, 200) || null;
  const approval = String(fd.get("approval_mode") ?? b.approval_mode ?? "auto") === "staff" ? "staff" : "auto";
  await q(
    "update businesses set qualify_kind = $2, qualify_item = $3, qualify_min_pence = $4, programme_terms = $5, approval_mode = $6 where id = $1",
    [b.id, kind, kind === "item" ? item : null, kind === "min_spend" ? pence : kind === "item" ? (Number.isFinite(pence) ? pence : (b.qualify_min_pence ?? null)) : null, terms, approval],
  );
  const { getBusiness } = await import("@/lib/store");
  const fresh = await getBusiness(b.id);
  if (fresh) await onBusinessChanged(fresh); // terms appear on the back of the Wallet cards
  revalidatePath("/portal/settings");
  return { ok: "Saved." };
}

export async function saveMessageSettingsAction(_p: FormState, fd: FormData): Promise<FormState> {
  const b = await requireBusiness();
  const days = Number(fd.get("winback_cooldown_days"));
  if (![14, 21, 30].includes(days)) return { error: "Pick 14, 21 or 30 days." };
  await q("update businesses set winback_cooldown_days = $2 where id = $1", [b.id, days]);
  revalidatePath("/portal/settings");
  return { ok: "Saved." };
}

export async function saveScanRulesAction(_p: FormState, fd: FormData): Promise<FormState> {
  const b = await requireBusiness();
  const freq = String(fd.get("frequency") ?? "");
  if (!["daily", "purchase", "unlimited"].includes(freq)) return { error: "Pick how often a card can earn." };
  const limits =
    freq === "daily"
      ? { max_stamps_per_day: 1, stamp_gap_minutes: 0 }
      : freq === "unlimited"
        ? { max_stamps_per_day: 0, stamp_gap_minutes: 0 }
        : {
            max_stamps_per_day: [0, 2, 3, 5].includes(Number(fd.get("max_stamps_per_day"))) ? Number(fd.get("max_stamps_per_day")) : 3,
            stamp_gap_minutes: [10, 30, 60].includes(Number(fd.get("stamp_gap_minutes"))) ? Number(fd.get("stamp_gap_minutes")) : 30,
          };
  const next = { ...rulesOf(b), ...limits, stamps_per_visit: int(fd.get("stamps_per_visit"), 1, 5, b.stamps_per_visit ?? 1) };
  await changeRules(b, next);
  await onBusinessChanged((await getBusiness(b.id))!);
  revalidatePath("/portal", "layout");
  return { ok: "Saved." };
}
