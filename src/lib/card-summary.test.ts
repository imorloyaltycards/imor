import { describe, expect, it } from "vitest";
import { cardSummary, ordinal, sampleProgress } from "./card-summary";

const base = { mode: "stamps", stamps_required: 9, stamps_per_visit: 1, points_required: 100, points_per_visit: 10, reward_text: "Regular hot drink" };

describe("cardSummary", () => {
  it("matches the Stitch wording", () => expect(cardSummary(base)).toBe("Buy 9, get your 10th Regular hot drink free."));
  it("drops a leading Free", () => expect(cardSummary({ ...base, reward_text: "Free coffee" })).toBe("Buy 9, get your 10th coffee free."));
  it("keeps rewards that already say what you get", () => expect(cardSummary({ ...base, stamps_required: 5, reward_text: "Next suit clean on us" })).toBe("Buy 5, then: Next suit clean on us."));
  it("counts purchases when 2 stamps a purchase", () => expect(cardSummary({ ...base, stamps_required: 10, stamps_per_visit: 2 })).toBe("Buy 5, get your 6th Regular hot drink free."));
  it("points", () => expect(cardSummary({ ...base, mode: "points" })).toBe("Earn 10 points a visit. 100 points (about 10 visits) = Regular hot drink."));
  it("ordinals", () => expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal).join(" ")).toBe("1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 101st"));
  it("progress", () => expect(sampleProgress(base, 3, 0)).toBe("3 of 9 stamps · 6 to go"));
});
