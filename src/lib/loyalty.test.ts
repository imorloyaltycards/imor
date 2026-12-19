import { describe, expect, it } from "vitest";
import { addVisit, applyRuleChange, canStampNow, checkStamp, frequencyOf, ukDayKey, type Rules } from "./loyalty";

const stamps10: Rules = { mode: "stamps", stamps_required: 10, points_per_visit: 10, points_required: 100, max_stamps_per_day: 1, stamp_gap_minutes: 0 };
const zero = { stamps: 0, points: 0, rewards_available: 0 };

describe("addVisit", () => {
  it("adds a stamp", () => {
    expect(addVisit(zero, stamps10)).toEqual({ stamps: 1, points: 0, rewards_available: 0 });
  });
  it("turns the 10th stamp into a reward and resets", () => {
    expect(addVisit({ ...zero, stamps: 9 }, stamps10)).toEqual({ stamps: 0, points: 0, rewards_available: 1 });
  });
  it("works in points mode", () => {
    const pts: Rules = { ...stamps10, mode: "points" };
    expect(addVisit({ ...zero, points: 95 }, pts)).toEqual({ stamps: 0, points: 5, rewards_available: 1 });
  });
});

describe("applyRuleChange never removes progress", () => {
  it("10 -> 5: customer on 7 gets a reward now and keeps 2", () => {
    const r = applyRuleChange({ ...zero, stamps: 7 }, stamps10, { ...stamps10, stamps_required: 5 });
    expect(r).toEqual({ stamps: 2, points: 0, rewards_available: 1 });
  });
  it("10 -> 12: stamps carry over", () => {
    const r = applyRuleChange({ ...zero, stamps: 7 }, stamps10, { ...stamps10, stamps_required: 12 });
    expect(r).toEqual({ stamps: 7, points: 0, rewards_available: 0 });
  });
  it("existing rewards are kept", () => {
    const r = applyRuleChange({ stamps: 3, points: 0, rewards_available: 2 }, stamps10, { ...stamps10, stamps_required: 3 });
    expect(r.rewards_available).toBe(3);
  });
  it("stamps -> points converts at the owner's rate", () => {
    const r = applyRuleChange({ ...zero, stamps: 4 }, stamps10, { ...stamps10, mode: "points", points_per_visit: 15 });
    expect(r).toEqual({ stamps: 0, points: 60, rewards_available: 0 });
  });
  it("points -> stamps rounds up in the customer's favour", () => {
    const pts: Rules = { ...stamps10, mode: "points" };
    const r = applyRuleChange({ ...zero, points: 41 }, pts, stamps10);
    expect(r.stamps).toBe(5);
  });
  it("stamps per purchase: 2 stamps a visit", () => {
    const r = addVisit({ ...zero, stamps: 9 }, { ...stamps10, stamps_per_visit: 2 });
    expect(r).toEqual({ stamps: 1, points: 0, rewards_available: 1 });
  });
  it("stamps (2 a visit) -> points rounds up, never loses a part-visit", () => {
    const from = { ...stamps10, stamps_per_visit: 2 };
    const r = applyRuleChange({ ...zero, stamps: 3 }, from, { ...from, mode: "points", points_per_visit: 10, points_required: 100 });
    expect(r.points).toBe(15);
  });
  it("stamps -> points that reaches the goal unlocks a reward and keeps the rest", () => {
    const r = applyRuleChange({ stamps: 9, points: 0, rewards_available: 1 }, stamps10, { ...stamps10, mode: "points", points_per_visit: 10, points_required: 50 });
    expect(r).toEqual({ stamps: 0, points: 40, rewards_available: 2 });
  });
  it("round trip never loses progress", () => {
    const pts: Rules = { ...stamps10, mode: "points", points_per_visit: 10, points_required: 100 };
    const there = applyRuleChange({ ...zero, stamps: 6 }, stamps10, pts);
    const back = applyRuleChange(there, pts, stamps10);
    expect(back.stamps).toBe(6);
  });
});

describe("daily limit", () => {
  it("allows 1 per day by default", () => {
    expect(canStampNow(0, stamps10)).toBe(true);
    expect(canStampNow(1, stamps10)).toBe(false);
  });
  it("every purchase: waits between scans and caps the day", () => {
    const cafe = { ...stamps10, max_stamps_per_day: 3, stamp_gap_minutes: 30 };
    expect(checkStamp(1, 10, cafe)).toEqual({ ok: false, reason: "too_soon", minutesLeft: 20 });
    expect(checkStamp(1, 31, cafe)).toEqual({ ok: true });
    expect(checkStamp(1, 1, cafe, { sameVisit: true })).toEqual({ ok: true });
    expect(checkStamp(3, 120, cafe)).toEqual({ ok: false, reason: "daily_max" });
    expect(checkStamp(3, 1, cafe, { sameVisit: true })).toEqual({ ok: false, reason: "daily_max" });
  });
  it("no limit", () => {
    const free = { ...stamps10, max_stamps_per_day: 0, stamp_gap_minutes: 0 };
    expect(checkStamp(50, 2, free)).toEqual({ ok: true });
    expect(checkStamp(50, null, free)).toEqual({ ok: true });
    expect(frequencyOf(free)).toBe("unlimited");
    expect(frequencyOf(stamps10)).toBe("daily");
    expect(frequencyOf({ max_stamps_per_day: 3, stamp_gap_minutes: 30 })).toBe("purchase");
  });
  it("a duplicate scan within a minute never adds a second stamp, even with no limit", () => {
    const free = { ...stamps10, max_stamps_per_day: 0, stamp_gap_minutes: 0 };
    expect(checkStamp(1, 0.2, free)).toEqual({ ok: false, reason: "too_soon", minutesLeft: 1 });
    expect(checkStamp(1, 0.2, free, { sameVisit: true })).toEqual({ ok: true });
    expect(checkStamp(1, 1.5, free)).toEqual({ ok: true });
  });
  it("uses UK time for the day boundary", () => {
    // 23:30 UTC on 30 June is 00:30 BST on 1 July
    expect(ukDayKey(new Date("2027-06-30T23:30:00Z"))).toBe("01/07/2027");
  });
});

describe("Larks: 10 paid stamps -> 9 paid + 10th free", () => {
  const stamps9: Rules = { ...stamps10, stamps_required: 9 };
  const cases: [string, { stamps: number; points: number; rewards_available: number }, { stamps: number; points: number; rewards_available: number }][] = [
    ["new card stays empty", zero, zero],
    ["part-filled card keeps its stamps", { ...zero, stamps: 5 }, { ...zero, stamps: 5 }],
    ["8 stamps stay 8 (one more paid visit to the reward)", { ...zero, stamps: 8 }, { ...zero, stamps: 8 }],
    ["9 stamps unlock the reward now", { ...zero, stamps: 9 }, { ...zero, stamps: 0, rewards_available: 1 }],
    ["earned rewards are kept", { ...zero, stamps: 3, rewards_available: 2 }, { ...zero, stamps: 3, rewards_available: 2 }],
    ["earned reward + 9 stamps = 2 rewards", { ...zero, stamps: 9, rewards_available: 1 }, { ...zero, stamps: 0, rewards_available: 2 }],
  ];
  for (const [name, before, after] of cases) {
    it(name, () => {
      expect(applyRuleChange(before, stamps10, stamps9)).toEqual(after);
    });
  }
  it("never takes anything away from any card", () => {
    for (let s = 0; s < 10; s++)
      for (let r = 0; r < 3; r++) {
        const a = applyRuleChange({ ...zero, stamps: s, rewards_available: r }, stamps10, stamps9);
        expect(a.rewards_available).toBeGreaterThanOrEqual(r);
        expect(a.stamps + a.rewards_available * 9).toBeGreaterThanOrEqual(s + r * 9);
      }
  });
});
