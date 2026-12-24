import { describe, expect, it } from "vitest";
import { checkPassword, hashPassword } from "../src/auth/passwords.js";
import { events } from "../src/events/schedule.js";
import { iconUrl } from "../src/gw2/icons.js";
import { afterFees } from "../src/gw2/prices.js";
import type { Achievement } from "../src/gw2/types.js";
import { decrypt, encrypt } from "../src/lib/crypto.js";
import { lastDailyReset, lastWeeklyReset, nextWeeklyReset } from "../src/lib/time.js";
import { earnedPoints } from "../src/views/achievements.js";
import { birthday } from "../src/views/birthdays.js";
import { readable } from "../src/views/dailies.js";
import { facts, itemDetails, plainText } from "../src/views/details.js";

describe("API key encryption", () => {
  it("round-trips and never repeats itself", () => {
    const a = encrypt("secret", "user-1");
    expect(a).not.toContain("secret");
    expect(a).not.toBe(encrypt("secret", "user-1"));
    expect(decrypt(a, "user-1")).toBe("secret");
  });
  it("rejects tampering, another user's row and the wrong key", () => {
    const stored = encrypt("secret", "user-1");
    const parts = stored.split(".");
    const body = Buffer.from(parts[3]!, "base64url");
    body[0]! ^= 1;
    expect(() => decrypt([...parts.slice(0, 3), body.toString("base64url")].join("."), "user-1")).toThrow();
    expect(() => decrypt(stored, "user-2")).toThrow();
    expect(() => decrypt(stored, "user-1", Buffer.alloc(32, 1))).toThrow();
  });
});

describe("passwords", () => {
  it("uses Argon2id", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await checkPassword(hash, "correct horse battery")).toBe(true);
    expect(await checkPassword(hash, "wrong")).toBe(false);
    expect(await checkPassword(undefined, "not a real password")).toBe(false);
  });
});

describe("resets", () => {
  it("finds the daily reset", () => {
    expect(lastDailyReset(Date.UTC(2026, 11, 22, 23, 59))).toBe(Date.UTC(2026, 11, 22));
  });
  it("moves the weekly reset at 07:30 UTC on Monday", () => {
    const monday = Date.UTC(2026, 11, 21, 7, 30);
    expect(lastWeeklyReset(monday - 1)).toBe(monday - 7 * 86_400_000);
    expect(lastWeeklyReset(monday)).toBe(monday);
    expect(nextWeeklyReset(monday)).toBe(monday + 7 * 86_400_000);
  });
});

describe("achievement points", () => {
  const base = {
    tiers: [
      { count: 5, points: 1 },
      { count: 10, points: 4 },
    ],
  } as Achievement;
  it("counts reached tiers", () => {
    expect(earnedPoints(base, undefined)).toBe(0);
    expect(earnedPoints(base, { id: 1, current: 5, done: false })).toBe(1);
    expect(earnedPoints(base, { id: 1, done: true })).toBe(5);
  });
  it("respects the cap on repeats", () => {
    expect(earnedPoints({ ...base, point_cap: 12 }, { id: 1, current: 5, done: false, repeated: 9 })).toBe(12);
    expect(earnedPoints({ ...base, point_cap: -1 }, { id: 1, current: 5, done: false, repeated: 2 })).toBe(11);
  });
});

describe("text", () => {
  it("cleans up game text and ids", () => {
    expect(plainText("Refine into <c=@flavor>Ingots.</c><br>Neat")).toBe("Refine into Ingots.\nNeat");
    expect(readable("claw_of_jormag")).toBe("Claw of Jormag");
    expect(readable("inquest_golem_mark_ii")).toBe("Inquest Golem Mark II");
    expect(readable("dragons_stand_heros_choice_chest")).toBe("Dragon's Stand");
  });
  it("only accepts ArenaNet's icon addresses", () => {
    expect(iconUrl(`https://render.guildwars2.com/file/${"A".repeat(40)}/12.png`)).toBe(
      `/icons/${"A".repeat(40)}/12.png`,
    );
    expect(iconUrl("https://example.com/x.png")).toBeNull();
  });
});

describe("trading post fees", () => {
  it("takes 5% and 10%, at least 1 copper each", () => {
    expect(afterFees(10_000)).toBe(8500);
    expect(afterFees(4)).toBe(2);
    expect(afterFees(1)).toBe(0);
    expect(afterFees(0)).toBe(0);
  });
});

describe("event schedule", () => {
  it("has valid, unique events", () => {
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    for (const event of events) {
      expect(event.starts.length).toBeGreaterThan(0);
      expect(event.starts).toEqual([...new Set(event.starts)].sort((a, b) => a - b));
      expect(event.starts.every((s) => s >= 0 && s < 1440)).toBe(true);
      expect(event.waypoint).toMatch(/^\[&[A-Za-z0-9+/]+=*\]$/);
    }
  });
  it("starts one standard world boss every 15 minutes", () => {
    const standard = events.filter((e) => e.group === "World bosses" && e.minutes === 15);
    const taken = new Set(standard.flatMap((e) => e.starts));
    expect(taken.size).toBe(96);
  });
});

describe("hover details", () => {
  it("joins values that differ by game mode, and drops repeats", () => {
    const blind = (duration: number) => ({ type: "Buff", status: "Blinded", duration, apply_count: 1 });
    expect(facts({ facts: [blind(2), blind(3), blind(2)] }, new Set())).toMatchObject([
      { text: "Blinded", value: "2s / 3s" },
    ]);
  });
  it("copes with facts that have nothing to show", () => {
    expect(
      facts({ facts: [{ type: "BuffArray" }, { type: "StunBreak", text: "StunBreak", value: true }] }, new Set()),
    ).toMatchObject([{ text: "Breaks stun", value: null }]);
  });
  it("copes with items the API doesn't know", () => {
    expect(itemDetails(undefined)).toEqual({ attributes: [], effects: [], bonuses: [], notes: [] });
  });
});

describe("character birthdays", () => {
  const DAY = 86_400_000;
  const created = "2015-06-23T10:00:00Z";
  const nth = (years: number) => Date.parse(created) + years * 365 * DAY;
  it("come every 365 days, at the minute the character was made", () => {
    expect(birthday({ created }, nth(11) - 1)).toMatchObject({
      turns: 11,
      at: nth(11),
      gift: { name: "Birthday Gift" },
    });
    expect(birthday({ created }, nth(11))).toMatchObject({ turns: 12, at: nth(12) });
    // Three leap days have gone by since 2015.
    expect(new Date(nth(11)).toISOString()).toBe("2026-06-20T10:00:00.000Z");
    expect(birthday({ created }, nth(1) - DAY).gift.contents).toContain("Mini Queen Jennah");
  });
  it("notice a gift that hasn't been picked up", () => {
    const at = (time: number) => new Date(time).toISOString();
    expect(birthday({ created, last_modified: at(nth(3) - DAY) }, nth(3) + DAY).waitingSince).toBe(nth(3));
    expect(birthday({ created, last_modified: at(nth(3) + 1) }, nth(3) + DAY).waitingSince).toBeNull();
    expect(birthday({ created, last_modified: created }, nth(0) + DAY).waitingSince).toBeNull();
    expect(birthday({ created }, nth(3) + DAY).waitingSince).toBeNull();
  });
});
