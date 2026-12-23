import { describe, expect, it } from "vitest";
import { countdown, roughly } from "./format";
import { comingUp, dueReminders, happeningNow, nextStart, occurrences } from "./timer";
import type { GameEvent } from "./types";

const event = (id: string, starts: number[], minutes: number): GameEvent => ({
  id,
  name: id,
  map: "",
  group: "",
  starts,
  minutes,
  wiki: id,
});
const at = (h: number, m = 0, s = 0) => Date.UTC(2026, 11, 22, h, m, s);
const hourly = event(
  "hourly",
  Array.from({ length: 24 }, (_, i) => i * 60),
  15,
);
const late = event("late", [23 * 60 + 50], 30);

describe("event timer", () => {
  it("knows what's on, and stops at the end", () => {
    expect(happeningNow([hourly], at(5)).map((r) => r.start)).toEqual([at(5)]);
    expect(happeningNow([hourly], at(5, 14, 59))).toHaveLength(1);
    expect(happeningNow([hourly], at(5, 15))).toHaveLength(0);
  });
  it("carries events over midnight", () => {
    const [run] = happeningNow([late], at(0, 10));
    expect(run!.end).toBe(at(0, 20));
  });
  it("lists what's next in order, across midnight", () => {
    expect(comingUp([late, hourly], at(23, 45), 3_600_000).map((r) => r.event.id)).toEqual(["late", "hourly"]);
  });
  it("finds the next start", () => {
    expect(nextStart(late, at(23, 50))).toBe(at(47, 50));
    expect(nextStart(hourly, at(5, 30))).toBe(at(6));
  });
  it("counts a full day once", () => {
    expect(occurrences([hourly], at(0), at(24)).length).toBe(24);
  });
  it("reminds exactly once, even when checks are uneven", () => {
    const checks = [at(4, 49), at(4, 49, 59), at(4, 50), at(4, 50, 1), at(4, 53)];
    const fired = checks.slice(1).flatMap((now, i) => dueReminders([hourly], checks[i]!, now, 10));
    expect(fired.map((r) => r.start)).toEqual([at(5)]);
  });
});

describe("format", () => {
  it("shows time left", () => {
    expect(countdown(65_000)).toBe("1:05");
    expect(countdown(3_665_000)).toBe("1:01:05");
    expect(roughly(90 * 60_000)).toBe("1h 30m");
  });
});
