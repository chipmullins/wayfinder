import { describe, expect, it } from "vitest";
import { pageFor } from "./usage";

describe("pageFor", () => {
  it("names a page without the private parts of its address", () => {
    expect(pageFor("/", true)).toBe("dashboard");
    expect(pageFor("/characters/Aurelia Dawnmere", true)).toBe("characters");
    expect(pageFor("/goals", true)).toBe("goals");
    expect(pageFor("/goals/3f1c", true)).toBe("goal");
    expect(pageFor("/events", false)).toBe("events");
  });
  it("counts every other address as sign-in for visitors", () => {
    expect(pageFor("/", false)).toBe("welcome");
    expect(pageFor("/wallet", false)).toBe("welcome");
  });
  it("skips the admin panel, reset links and addresses that don't exist", () => {
    for (const path of ["/admin", "/admin/users/1", "/reset", "/privacy", "/nothing", "/other", "/constructor"])
      expect(pageFor(path, true)).toBeNull();
  });
});
