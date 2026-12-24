import { KINDS, boxAround, toScreen, type Box, type Size, type View } from "@shared/map";
import type { PlaceKind, Point, ZoneMap } from "@shared/types";

/** Released after ArenaNet last redrew the map tiles, so their areas get an outline instead. */
const NOT_DRAWN = new Set(["Eternity's Garden", "Leyspring Hollows"]);

export interface Land {
  map: ZoneMap;
  box: Box;
  /** Drawn from the corner of the box, in map units. */
  outline: string | null;
}
interface Name {
  key: string;
  text: string;
  detail: string;
  spots: Point[];
}
export type NameKind = "region" | "map" | "sector";
export interface ShownName {
  key: string;
  text: string;
  detail: string;
  at: Point;
  kind: NameKind;
  size: number;
}

export const visibleKinds = (scale: number, shown: Set<PlaceKind>) =>
  new Set(KINDS.filter(({ kind, from }) => shown.has(kind) && scale >= from).map(({ kind }) => kind));
/** Icons shrink a little when a lot of the map is in view. */
export const iconSize = (scale: number) => Math.round(Math.max(18, Math.min(30, 14 + scale * 45)));

export const levelRange = ({ levels: [min, max] }: ZoneMap) =>
  !max ? "" : min === max || min === 0 ? `Level ${max}` : `Level ${min} to ${max}`;

function outlineOf(map: ZoneMap, box: Box): string {
  const from = ([x, y]: Point) => `${x - box.left} ${y - box.top}`;
  return map.sectors.map(({ outline }) => `M${outline.map(from).join("L")}Z`).join("");
}

export const landsOf = (maps: ZoneMap[]): Land[] =>
  maps.map((map) => {
    const box = boxAround([map]);
    return { map, box, outline: NOT_DRAWN.has(map.name) ? outlineOf(map, box) : null };
  });

export function landsIn(lands: Land[], view: View, size: Size) {
  const across = size.width / 2 / view.scale;
  const down = size.height / 2 / view.scale;
  return lands.filter(
    ({ box }) =>
      box.right > view.x - across &&
      box.left < view.x + across &&
      box.bottom > view.y - down &&
      box.top < view.y + down,
  );
}

const middle = (box: Box): Point => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

function regionNames(lands: Land[]): Name[] {
  return [...new Set(lands.map(({ map }) => map.region))].map((text) => {
    const spots = lands.filter((land) => land.map.region === text).map((land) => middle(land.box));
    const [x, y] = [average(spots.map((p) => p[0])), average(spots.map((p) => p[1]))];
    // Some regions are scattered, so the name goes on one of their maps instead of in between.
    const away = (p: Point) => Math.hypot(p[0] - x, p[1] - y);
    return { key: `region-${text}`, text, detail: "", spots: spots.sort((a, b) => away(a) - away(b)) };
  });
}

/** The middle, or a bit above or below it when a marker is in the way. */
const spotsIn = (box: Box) =>
  [0, -0.12, 0.12, -0.24, 0.24].map((shift): Point => {
    const [x, y] = middle(box);
    return [x, y + (box.bottom - box.top) * shift];
  });

/** Picks the names that fit without covering each other or the most important markers. */
export function namesFor(all: Land[], lands: Land[], view: View, size: Size, shown: Set<PlaceKind>): ShownName[] {
  const { scale } = view;
  const kinds = visibleKinds(scale, shown);
  const half = iconSize(scale) / 2;
  const taken: Box[] = lands.flatMap(({ map }) =>
    map.places
      .filter(({ kind }) => kinds.has(kind) && (kind === "waypoint" || kind === "dungeon" || kind === "raid"))
      .map(({ at }) => {
        const [x, y] = toScreen(view, size, at);
        return { left: x - half, right: x + half, top: y - half, bottom: y + half };
      }),
  );
  const names: ShownName[] = [];
  const place = (list: Name[], kind: NameKind, fontSize: number) => {
    for (const { spots, ...name } of list) {
      // Close to how wide the letters are, which is all this needs.
      const wide = (name.text.length * fontSize * 0.5) / 2 + 3;
      const tall = fontSize / 2 + 3;
      const extra = name.detail ? 16 : 0;
      const free = spots.find((spot) => {
        const [x, y] = toScreen(view, size, spot);
        return !taken.some(
          (t) => t.left < x + wide && t.right > x - wide && t.top < y + tall + extra && t.bottom > y - tall,
        );
      });
      if (!free) continue;
      const [x, y] = toScreen(view, size, free);
      taken.push({ left: x - wide, right: x + wide, top: y - tall, bottom: y + tall + extra });
      names.push({ ...name, at: free, kind, size: fontSize });
    }
  };
  if (scale < 0.045) place(regionNames(all), "region", 21);
  if (scale >= 0.02) {
    const roomy = scale > 0.07;
    place(
      lands.map(({ map, box }) => ({
        key: `map-${map.id}`,
        text: map.name,
        detail: roomy ? levelRange(map) : "",
        spots: spotsIn(box),
      })),
      "map",
      roomy ? 22 : scale > 0.035 ? 16 : 14,
    );
  }
  if (scale > 0.2) {
    const sectors = lands.flatMap(({ map }) =>
      map.sectors.map(({ name, at }, i) => ({ key: `sector-${map.id}-${i}`, text: name, detail: "", spots: [at] })),
    );
    place(sectors, "sector", 15);
  }
  return names;
}
