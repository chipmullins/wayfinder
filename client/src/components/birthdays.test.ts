import { describe, expect, it } from "vitest";
import { daysUntil, ordinal } from "./birthdays";

describe("birthdays", () => {
  it("counts calendar days", () => {
    const now = new Date(2026, 11, 24, 9).getTime();
    expect(daysUntil(new Date(2026, 11, 24, 23).getTime(), now)).toBe("Today");
    expect(daysUntil(new Date(2026, 11, 25, 22).getTime(), now)).toBe("Tomorrow");
    expect(daysUntil(new Date(2027, 0, 3, 1).getTime(), now)).toBe("In 10 days");
  });
  it("names years", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
    ]);
  });
});
