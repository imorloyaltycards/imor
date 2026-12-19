import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { insertOrder } from "./backup";

describe("insertOrder", () => {
  it("puts parents before children and ignores self-references", () => {
    const order = insertOrder(["rewards", "cards", "businesses", "events"], [
      { table: "cards", column: "business_id", ref: "businesses" },
      { table: "cards", column: "referred_by", ref: "cards" },
      { table: "events", column: "card_id", ref: "cards" },
      { table: "rewards", column: "card_id", ref: "cards" },
      { table: "rewards", column: "business_id", ref: "businesses" },
    ]);
    expect(order.indexOf("businesses")).toBeLessThan(order.indexOf("cards"));
    expect(order.indexOf("cards")).toBeLessThan(order.indexOf("events"));
    expect(order.indexOf("cards")).toBeLessThan(order.indexOf("rewards"));
    expect(order).toHaveLength(4);
  });
  it("refuses a real cycle", () => {
    expect(() => insertOrder(["a", "b"], [{ table: "a", column: "b_id", ref: "b" }, { table: "b", column: "a_id", ref: "a" }])).toThrow(/cycle/);
  });
});
