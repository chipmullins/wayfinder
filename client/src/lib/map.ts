import type { MapPlace, PlaceKind, Point, ZoneMap } from "./types";

/** The world point in the middle of the screen, and how many pixels one world unit takes. */
export interface View {
  x: number;
  y: number;
  scale: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const MAX_SCALE = 1.5;
/** At this zoom one tile pixel is one world unit. Each step out halves the detail. */
const TILE_ZOOM = 7;
const WORLD = { width: 81_920, height: 114_688 };

export interface Tile {
  zoom: number;
  x: number;
  y: number;
  /** World units along one side. */
  span: number;
}

/** The map tiles that cover the screen, at the zoom that looks sharp on it. */
export function tilesFor(view: View, size: Size, ratio: number): Tile[] {
  const wanted = TILE_ZOOM + Math.ceil(Math.log2(view.scale * ratio) - 0.3);
  const zoom = Math.max(0, Math.min(TILE_ZOOM, wanted));
  const span = 256 * 2 ** (TILE_ZOOM - zoom);
  const [left, top] = toWorld(view, size, [0, 0]);
  const [right, bottom] = toWorld(view, size, [size.width, size.height]);
  const tiles: Tile[] = [];
  for (let y = Math.max(0, Math.floor(top / span)); y * span < Math.min(bottom, WORLD.height); y++)
    for (let x = Math.max(0, Math.floor(left / span)); x * span < Math.min(right, WORLD.width); x++)
      tiles.push({ zoom, x, y, span });
  return tiles;
}

export const toScreen = (view: View, size: Size, [x, y]: Point): Point => [
  (x - view.x) * view.scale + size.width / 2,
  (y - view.y) * view.scale + size.height / 2,
];
export const toWorld = (view: View, size: Size, [x, y]: Point): Point => [
  (x - size.width / 2) / view.scale + view.x,
  (y - size.height / 2) / view.scale + view.y,
];

export function boxAround(maps: ZoneMap[]): Box {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const map of maps) {
    for (const sector of map.sectors) {
      for (const [x, y] of sector.outline) {
        box.left = Math.min(box.left, x);
        box.top = Math.min(box.top, y);
        box.right = Math.max(box.right, x);
        box.bottom = Math.max(box.bottom, y);
      }
    }
  }
  return box;
}

export function fit(box: Box, size: Size, margin = 24): View {
  const width = Math.max(1, size.width - margin * 2);
  const height = Math.max(1, size.height - margin * 2);
  return {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2,
    scale: Math.min(MAX_SCALE, width / (box.right - box.left), height / (box.bottom - box.top)),
  };
}

/** Zooms while keeping whatever is under the given screen point where it is. */
export function zoomAt(view: View, size: Size, at: Point, factor: number, minScale: number): View {
  const scale = Math.max(minScale, Math.min(MAX_SCALE, view.scale * factor));
  const [x, y] = toWorld(view, size, at);
  return {
    x: x - (at[0] - size.width / 2) / scale,
    y: y - (at[1] - size.height / 2) / scale,
    scale,
  };
}

export const keepInside = (view: View, box: Box): View => ({
  ...view,
  x: Math.max(box.left, Math.min(box.right, view.x)),
  y: Math.max(box.top, Math.min(box.bottom, view.y)),
});

export function nearest<T extends { at: Point }>(things: Iterable<T>, [x, y]: Point, within: number): T | null {
  let best: T | null = null;
  let closest = within;
  for (const thing of things) {
    const distance = Math.hypot(thing.at[0] - x, thing.at[1] - y);
    if (distance <= closest) {
      best = thing;
      closest = distance;
    }
  }
  return best;
}

export const KINDS: { kind: PlaceKind; label: string; one: string; from: number }[] = [
  { kind: "waypoint", label: "Waypoints", one: "Waypoint", from: 0.07 },
  { kind: "dungeon", label: "Dungeons and fractals", one: "Dungeon", from: 0 },
  { kind: "raid", label: "Raids", one: "Raid", from: 0 },
  { kind: "landmark", label: "Points of interest", one: "Point of interest", from: 0.13 },
  { kind: "vista", label: "Vistas", one: "Vista", from: 0.13 },
  { kind: "heart", label: "Hearts", one: "Renown heart", from: 0.13 },
  { kind: "hero", label: "Hero challenges", one: "Hero challenge", from: 0.13 },
  { kind: "mastery", label: "Mastery insights", one: "Mastery insight", from: 0.13 },
];

export interface Found {
  key: string;
  label: string;
  detail: string;
  map: ZoneMap;
  place?: MapPlace;
}

/** Maps first, then places. Names that start with the search come before names that only contain it. */
export function search(maps: ZoneMap[], query: string, limit = 8): Found[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const hits: { rank: number; found: Found }[] = [];
  const add = (found: Found, base: number) => {
    const at = found.label.toLowerCase().indexOf(needle);
    if (at >= 0) hits.push({ rank: base + (at ? 1 : 0), found });
  };
  for (const map of maps) {
    add({ key: `${map.id}`, label: map.name, detail: map.region, map }, 0);
    map.places.forEach((place, i) => {
      // Every vista has the same name, so a list of them is no use.
      if (place.kind === "vista" || place.kind === "hero" || place.kind === "mastery") return;
      const kind = KINDS.find((k) => k.kind === place.kind)!.one;
      add({ key: `${map.id}-${i}`, label: place.name, detail: `${kind}, ${map.name}`, map, place }, 2);
    });
  }
  return hits
    .sort((a, b) => a.rank - b.rank || a.found.label.localeCompare(b.found.label))
    .slice(0, limit)
    .map((hit) => hit.found);
}
