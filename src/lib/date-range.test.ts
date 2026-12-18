import { describe, expect, it } from "vitest";
import { parseRange, presetRange, previousPeriod, sameTimeLastYear, ukToday } from "./date-range";

const T = "2026-12-18";
describe("presets (UK dates, inclusive)", () => {
  it("today / yesterday / 7 / 30 days", () => {
    expect(presetRange("today", T)).toMatchObject({ from: T, to: T });
    expect(presetRange("yesterday", T)).toMatchObject({ from: "2026-12-17", to: "2026-12-17" });
    expect(presetRange("7d", T)).toMatchObject({ from: "2026-12-12", to: T });
    expect(presetRange("30d", T)).toMatchObject({ from: "2026-11-19", to: T });
  });
  it("months and years", () => {
    expect(presetRange("this_month", T)).toMatchObject({ from: "2026-12-01", to: T });
    expect(presetRange("last_month", T)).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
    expect(presetRange("last_month", "2026-03-31")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(presetRange("3m", T)).toMatchObject({ from: "2026-09-19", to: T });
    expect(presetRange("this_year", T)).toMatchObject({ from: "2026-01-01", to: T });
    expect(presetRange("last_year", T)).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
    expect(presetRange("all", T, "2026-12-17")).toMatchObject({ from: "2026-12-17", to: T });
  });
});

describe("custom ranges are validated", () => {
  it("swaps inverted dates", () => {
    expect(parseRange({ range: "custom", from: "2026-12-10", to: "2026-12-01" }, { today: T })).toMatchObject({ from: "2026-12-01", to: "2026-12-10" });
  });
  it("never goes into the future", () => {
    const r = parseRange({ range: "custom", from: "2026-12-01", to: "2027-01-31" }, { today: T });
    expect(r.to).toBe(T);
    expect(r.error).toBeTruthy();
  });
  it("rejects junk and falls back", () => {
    expect(parseRange({ range: "custom", from: "2026-02-31", to: "x" }, { today: T }).key).toBe("30d");
    expect(parseRange({ range: "'; drop table" }, { today: T }).key).toBe("30d");
  });
});

describe("comparisons", () => {
  it("previous equal-length period", () => {
    expect(previousPeriod({ key: "30d", from: "2026-11-19", to: T })).toEqual({ from: "2026-10-20", to: "2026-11-18" });
    expect(previousPeriod({ key: "last_month", from: "2026-11-01", to: "2026-11-30" })).toEqual({ from: "2026-10-01", to: "2026-10-31" });
  });
  it("same time last year", () => {
    expect(sameTimeLastYear({ from: "2026-12-01", to: "2026-12-31" })).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });
});

describe("UK today", () => {
  it("uses London time, not UTC (BST)", () => {
    // 23:30 UTC on 30 June = 00:30 on 1 July in London
    expect(ukToday(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
    // 23:30 UTC on 30 Dec = 23:30 GMT, still 30 Dec
    expect(ukToday(new Date("2026-12-30T23:30:00Z"))).toBe("2026-12-30");
  });
});

describe("edges", () => {
  it("leap years", () => {
    expect(presetRange("last_month", "2028-03-15")).toMatchObject({ from: "2028-02-01", to: "2028-02-29" });
    expect(parseRange({ range: "custom", from: "2028-02-29", to: "2028-02-29" }, { today: "2028-03-01" })).toMatchObject({ from: "2028-02-29" });
    expect(parseRange({ range: "custom", from: "2027-02-29", to: "2027-03-01" }, { today: T }).key).toBe("30d");
  });
  it("year end", () => {
    expect(presetRange("this_year", "2027-01-01")).toMatchObject({ from: "2027-01-01", to: "2027-01-01" });
    expect(presetRange("last_month", "2027-01-05")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });
  it("UK date format", async () => {
    const { rangeText } = await import("./date-range");
    expect(rangeText({ from: "2026-11-19", to: "2026-12-18" })).toBe("19/11/2026 – 18/12/2026");
  });
});
