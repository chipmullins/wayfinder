import { describe, expect, it } from "vitest";
import { boxAround, fit, nearest, search, tilesFor, toScreen, toWorld, zoomAt } from "./map";
import type { Point, ZoneMap } from "./types";

const map = (id: number, name: string, left: number): ZoneMap => ({
  id,
  name,
  region: "Kryta",
  levels: [1, 15],
  sectors: [
    {
      name: "Field",
      at: [left + 50, 50],
      outline: [
        [left, 0],
        [left + 100, 0],
        [left + 100, 100],
      ],
    },
  ],
  places: [
    { kind: "waypoint", name: `Old ${name} Waypoint`, at: [left + 10, 10], link: "[&AAAA]" },
    { kind: "vista", name: "Vista", at: [left + 90, 20] },
  ],
});
const maps = [map(1, "Queensdale", 0), map(2, "Kessex Hills", 100)];
const size = { width: 448, height: 248 };

describe("map view", () => {
  it("fits an area on screen", () => {
    const view = fit(boxAround(maps), size);
    expect(view).toEqual({ x: 100, y: 50, scale: 1.5 });
    expect(fit(boxAround(maps), { width: 148, height: 500 }).scale).toBe(0.5);
  });
  it("converts there and back", () => {
    const view = { x: 40, y: 60, scale: 0.25 };
    expect(toWorld(view, size, toScreen(view, size, [12, 34]))).toEqual([12, 34]);
  });
  it("keeps the point under the pointer still while zooming, and stops at the limits", () => {
    const view = { x: 40, y: 60, scale: 0.25 };
    const at: Point = [30, 200];
    const closer = zoomAt(view, size, at, 2, 0.1);
    expect(closer.scale).toBe(0.5);
    const [x, y] = toWorld(closer, size, at);
    const before = toWorld(view, size, at);
    expect(x).toBeCloseTo(before[0]);
    expect(y).toBeCloseTo(before[1]);
    expect(zoomAt(view, size, at, 0.01, 0.1).scale).toBe(0.1);
  });
  it("covers the screen with tiles at a sharp zoom", () => {
    const screen = { width: 512, height: 256 };
    const tiles = tilesFor({ x: 1024, y: 640, scale: 1 }, screen, 1);
    expect(tiles.map((t) => `${t.zoom}/${t.x}/${t.y}`)).toEqual(["7/3/2", "7/4/2"]);
    expect(tilesFor({ x: 1024, y: 640, scale: 0.25 }, screen, 1)[0]!.zoom).toBe(5);
    expect(tilesFor({ x: 1024, y: 640, scale: 0.25 }, screen, 2)[0]!.zoom).toBe(6);
    // Nothing past the edge of the world
    expect(tilesFor({ x: 0, y: 0, scale: 1 }, screen, 1)).toHaveLength(1);
  });
  it("picks the closest place within reach", () => {
    expect(nearest(maps[0]!.places, [14, 10], 8)?.kind).toBe("waypoint");
    expect(nearest(maps[0]!.places, [50, 50], 8)).toBeNull();
  });
});

describe("map search", () => {
  it("lists maps before places and skips unnamed ones", () => {
    expect(search(maps, "queens").map((hit) => hit.label)).toEqual(["Queensdale", "Old Queensdale Waypoint"]);
    expect(search(maps, "vista")).toEqual([]);
    expect(search(maps, "k")).toEqual([]);
  });
});
