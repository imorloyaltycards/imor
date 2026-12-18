import { describe, expect, it } from "vitest";
import { isOverdue } from "./absence";

describe("later than usual", () => {
  it("flags a daily regular after a few days, not a monthly one", () => {
    expect(isOverdue({ days_away: 4, usual_gap: 1 })).toBe(true);
    expect(isOverdue({ days_away: 4, usual_gap: 30 })).toBe(false);
    expect(isOverdue({ days_away: 61, usual_gap: 30 })).toBe(true);
  });
  it("needs at least two visits to know someone's habit", () => {
    expect(isOverdue({ days_away: 100, usual_gap: null })).toBe(false);
  });
});

describe("later than usual needs a pattern", () => {
  it("ignores customers with fewer than 3 visits", () => {
    expect(isOverdue({ days_away: 100, usual_gap: 5, total_visits: 2 })).toBe(false);
    expect(isOverdue({ days_away: 100, usual_gap: 5, total_visits: 3 })).toBe(true);
  });
});
