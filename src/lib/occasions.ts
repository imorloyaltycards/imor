import "server-only";
import { q, type Q } from "./db";
import type { Business, Card } from "./store";
import { issueReward, rewardSettings, type Reward } from "./rewards";
import { hasFeature } from "./plan";

/* ---------- Second-visit reward (Standard, Asif 18 Dec 2026) ----------
 * After a customer's first real visit, a treat for coming back: usable from the next day (so it needs a later
 * visit on a different day), until the owner's window ends. Once per card; a card sharing a mobile number with a
 * card that already had one doesn't get another.
 */
export async function maybeSecondVisit(t: Q, b: Business, before: Card, staffId: string | null): Promise<Reward | null> {
  if (before.total_visits !== 0 || !hasFeature(b, "second_visit")) return null;
  const s = rewardSettings(b).secondVisit;
  if (!s.enabled) return null;
  if (before.phone) {
    const [dup] = await t<{ id: string }>(
      `select r.id from rewards r join cards c on c.id = r.card_id
        where c.business_id = $1 and c.phone = $2 and c.id <> $3 and r.source = 'second_visit' limit 1`,
      [b.id, before.phone, before.id],
    );
    if (dup) return null;
  }
  return issueReward(
    b,
    {
      cardId: before.id,
      source: "second_visit",
      title: s.reward,
      message: `It was lovely meeting you! Come back within ${s.days} days and enjoy: ${s.reward.toLowerCase()}.`,
      expiresInDays: s.days,
      fromTomorrow: true,
      idemKey: `second:${before.id}`,
    },
    { staffId, owner: staffId == null },
    t,
  );
}

/* ---------- Birthday treat (Premium) ----------
 * Day and month only, never the year. One treat per card per year, valid for `validDays` from the birthday.
 * A birthday added on the day itself only counts from next year (stops "it's my birthday today" abuse).
 */

const ukToday = () => {
  const [y, m, d] = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** This year's birthday as a UTC date (29 Feb -> 28 Feb in other years). */
function birthdayThisYear(day: number, month: number, year: number) {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const d = month === 2 && day === 29 && !leap ? 28 : day;
  return new Date(Date.UTC(year, month - 1, d));
}

export function birthdayWindow(c: Pick<Card, "birthday_day" | "birthday_month" | "birthday_set_at">, validDays: number) {
  if (!c.birthday_day || !c.birthday_month) return null;
  const today = ukToday();
  for (const year of [today.getUTCFullYear(), today.getUTCFullYear() - 1]) {
    const start = birthdayThisYear(c.birthday_day, c.birthday_month, year);
    const daysIn = Math.round((today.getTime() - start.getTime()) / 86_400_000);
    if (daysIn >= 0 && daysIn < validDays) {
      if (c.birthday_set_at && new Date(c.birthday_set_at).getTime() >= start.getTime()) return null;
      return { year, daysLeft: validDays - daysIn - 1 };
    }
  }
  return null;
}

export async function issueBirthdayIfDue(b: Business, c: Card, t?: Q): Promise<Reward | null> {
  if (!hasFeature(b, "birthday")) return null;
  const s = rewardSettings(b).birthday;
  if (!s.enabled) return null;
  const w = birthdayWindow(c, s.validDays);
  if (!w) return null;
  return issueReward(
    b,
    {
      cardId: c.id,
      source: "birthday",
      title: s.reward,
      message: `Happy birthday, ${c.first_name}! 🎂 Enjoy this on us.`,
      expiresInDays: w.daysLeft,
      idemKey: `bday:${c.id}:${w.year}`,
    },
    { staffId: null, owner: false },
    t,
  );
}

/** Daily job: today's birthdays (and any missed in the window) for shops with birthday treats on. */
export async function birthdaysForToday(b: Business) {
  if (!hasFeature(b, "birthday") || !rewardSettings(b).birthday.enabled) return [];
  return q<Card>(
    `select c.* from cards c
      where c.business_id = $1 and c.birthday_day is not null
        and not exists (select 1 from rewards r where r.card_id = c.id and r.source = 'birthday'
                         and r.issued_at > now() - interval '300 days')`,
    [b.id],
  );
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const validBirthday = (day: number, month: number) =>
  Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
