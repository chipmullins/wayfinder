import { describe, expect, it } from "vitest";
import { change, dayTicks, dayTime, inRange, segments, ticks } from "./chart";

const points = (...days: number[]) =>
  days.map((day) => ({ day: `2026-12-${String(day).padStart(2, "0")}`, value: day }));

describe("chart maths", () => {
  it("picks round ticks that cover the data", () => {
    expect(ticks(1203, 1391)).toEqual([1200, 1250, 1300, 1350, 1400]);
    expect(ticks(0.1, 0.42)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
  });
  it("still has a scale when nothing changed", () => {
    for (const value of [0, 312, 5_000_000]) {
      const scale = ticks(value, value);
      expect(scale.length).toBeGreaterThan(1);
      expect(scale[0]).toBeLessThanOrEqual(value);
      expect(scale.at(-1)).toBeGreaterThan(value);
    }
  });
  it("marks the stretches with missed days", () => {
    expect(segments(points(1, 2, 3, 7, 8)).map((s) => [s.points.length, s.missed])).toEqual([
      [3, false],
      [2, true],
      [2, false],
    ]);
    expect(segments(points(1))).toEqual([]);
  });
  it("labels the last day and never repeats one", () => {
    const [first, last] = [dayTime("2026-12-01"), dayTime("2026-12-22")];
    expect(dayTicks(first, last, 5).at(-1)).toBe(last);
    expect(dayTicks(last, last, 5)).toEqual([last]);
  });
  it("filters by range and compares the ends", () => {
    expect(inRange(points(1, 15, 22), 10, dayTime("2026-12-22") + 1)).toHaveLength(2);
    expect(change([1, null, 4], (v) => v)).toBe(3);
    expect(change([null, 4], (v) => v)).toBeNull();
  });
});
