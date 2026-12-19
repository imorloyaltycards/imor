import { describe, expect, it } from "vitest";
import { addDaysTo, isOpen, localDate, openDaysText, tradingDaysBetween, weekdayIndex } from "./trading";

const MON_FRI = 0b0011111; // Mon..Fri
const NO_WED = 127 & ~(1 << 2);

describe("trading days", () => {
  it("weekday index: 21 Dec 2026 is a Monday", () => {
    expect(weekdayIndex("2026-12-21")).toBe(0);
    expect(weekdayIndex("2026-12-27")).toBe(6);
  });
  it("open every day = calendar days", () => {
    expect(tradingDaysBetween("2026-12-21", "2026-12-25", 127)).toBe(4);
    expect(tradingDaysBetween("2026-12-01", "2026-12-31", 127)).toBe(30);
  });
  it("same day or earlier = 0", () => {
    expect(tradingDaysBetween("2026-12-21", "2026-12-21", 127)).toBe(0);
    expect(tradingDaysBetween("2026-12-22", "2026-12-21", 127)).toBe(0);
  });
  it("skips closed weekdays", () => {
    expect(tradingDaysBetween("2026-12-21", "2026-12-25", NO_WED)).toBe(3);
    // Fri 18 Dec → Mon 21 Dec, closed weekends: only Monday counts
    expect(tradingDaysBetween("2026-12-18", "2026-12-21", MON_FRI)).toBe(1);
  });
  it("skips closures, inclusive of both ends", () => {
    const xmas = [{ start_date: "2026-12-24", end_date: "2026-12-27" }];
    expect(tradingDaysBetween("2026-12-21", "2026-12-28", 127, xmas)).toBe(3); // 22, 23, 28
    expect(isOpen("2026-12-24", 127, xmas)).toBe(false);
    expect(isOpen("2026-12-28", 127, xmas)).toBe(true);
  });
  it("closures and closed weekdays together", () => {
    const c = [{ start_date: "2027-01-04", end_date: "2027-01-08" }]; // a whole Mon–Fri week shut
    expect(tradingDaysBetween("2027-01-01", "2027-01-15", MON_FRI, c)).toBe(5); // only 11–15 Jan
  });
  it("leap day and year end", () => {
    expect(tradingDaysBetween("2028-02-27", "2028-03-01", 127)).toBe(3); // 28, 29 Feb, 1 Mar
    expect(tradingDaysBetween("2026-12-30", "2027-01-02", 127)).toBe(3);
  });
  it("local date follows UK time incl. BST", () => {
    expect(localDate("2026-06-30T23:30:00Z")).toBe("2026-07-01"); // 00:30 BST
    expect(localDate("2026-12-31T23:30:00Z")).toBe("2026-12-31"); // GMT
    expect(localDate("2027-03-28T00:30:00Z")).toBe("2027-03-28");
  });
  it("addDaysTo", () => {
    expect(addDaysTo("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysTo("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("opening days text", () => {
    expect(openDaysText(127)).toBe("Every day");
    expect(openDaysText(MON_FRI)).toBe("Mon–Fri");
    expect(openDaysText(0b1111110)).toBe("Tue–Sun");
    expect(openDaysText(0b0010101)).toBe("Mon, Wed, Fri");
  });
});
