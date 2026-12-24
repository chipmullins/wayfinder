import { gw2Get } from "../gw2/client.js";
import { lookup, remember } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import type { Floor, FloorMap } from "../gw2/types.js";

type PlaceKind = "waypoint" | "landmark" | "vista" | "heart" | "hero" | "mastery" | "dungeon" | "raid";
type Point = [number, number];

interface Place {
  kind: PlaceKind;
  name: string;
  at: Point;
  link?: string;
}
export interface ZoneMap {
  id: number;
  name: string;
  region: string;
  levels: [number, number];
  sectors: { name: string; at: Point; outline: Point[] }[];
  places: Place[];
}

/** Floor 1 has the whole world except the Crystal Desert, which is on 49. */
const FLOORS = [1, 49];
/** The aerodrome sits right on top of Lion's Arch. */
const HIDDEN = new Set([1155]);

const ICONS: Partial<Record<PlaceKind, string>> = {
  waypoint: "map_waypoint",
  landmark: "map_poi",
  vista: "map_vista",
  heart: "map_heart_full",
  hero: "map_heropoint",
  dungeon: "map_dungeon",
  raid: "map_raid_entrance",
};

/** The API calls every entrance an "unlock", along with mounts and story pickups. Only the icon tells them apart. */
const ENTRANCES: Record<string, { kind: PlaceKind; name: string }> = {
  "102478": { kind: "dungeon", name: "Dungeon entrance" },
  "514379": { kind: "dungeon", name: "Fractals of the Mists" },
  "1128644": { kind: "raid", name: "Raid entrance" },
};

const round = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

export function places(map: FloorMap): Place[] {
  const found: Place[] = [];
  for (const poi of Object.values(map.points_of_interest)) {
    const at = round(poi.coord);
    const link = poi.chat_link;
    if (poi.type === "waypoint") found.push({ kind: "waypoint", name: poi.name ?? "Waypoint", at, link });
    else if (poi.type === "vista") found.push({ kind: "vista", name: poi.name ?? "Vista", at, link });
    else if (poi.type === "landmark" && poi.name) found.push({ kind: "landmark", name: poi.name, at, link });
    else if (poi.type === "unlock") {
      const entrance = ENTRANCES[poi.icon?.match(/\/(\d+)\.png$/)?.[1] ?? ""];
      if (entrance) found.push({ kind: entrance.kind, name: poi.name ?? entrance.name, at, link });
    }
  }
  // The API's chat links for hearts open an unrelated waypoint or landmark with the same number, so they're left out.
  for (const { objective, coord } of Object.values(map.tasks))
    found.push({ kind: "heart", name: objective.replace(/\.$/, ""), at: round(coord) });
  for (const { coord } of map.skill_challenges) found.push({ kind: "hero", name: "Hero challenge", at: round(coord) });
  for (const { coord } of map.mastery_points ?? [])
    found.push({ kind: "mastery", name: "Mastery insight", at: round(coord) });
  return found;
}

/** Keeps the maps anyone can walk into. Story and raid copies of a map have no waypoints. */
export function openWorld(floors: Floor[], publicIds: Set<number>): ZoneMap[] {
  const maps = new Map<number, ZoneMap>();
  for (const floor of floors) {
    for (const region of Object.values(floor.regions)) {
      for (const [key, map] of Object.entries(region.maps)) {
        const id = Number(key);
        if (maps.has(id) || HIDDEN.has(id) || !publicIds.has(id)) continue;
        if (!Object.values(map.points_of_interest).some((poi) => poi.type === "waypoint")) continue;
        const sectors = Object.values(map.sectors)
          .filter((sector) => sector.bounds.length > 2)
          .map((sector) => ({ name: sector.name ?? "", at: round(sector.coord), outline: sector.bounds.map(round) }));
        if (!sectors.length) continue;
        maps.set(id, {
          id,
          name: map.name,
          region: region.name,
          levels: [map.min_level, map.max_level],
          sectors,
          places: places(map),
        });
      }
    }
  }
  return [...maps.values()];
}

export async function worldMap() {
  const [maps, files] = await Promise.all([
    remember("world-map", async () => {
      const floors = await Promise.all(FLOORS.map((floor) => gw2Get<Floor>(`/v2/continents/1/floors/${floor}`)));
      const ids = floors.flatMap((floor) => Object.values(floor.regions).flatMap((r) => Object.keys(r.maps)));
      const info = await lookup("maps", ids);
      const open = openWorld(floors, new Set([...info.values()].filter((m) => m.type === "Public").map((m) => m.id)));
      // An empty map would otherwise be kept for two weeks.
      if (!open.length) throw new Error("the API sent no maps");
      return open;
    }),
    lookup("files", Object.values(ICONS)),
  ]);
  const icons = Object.fromEntries(
    Object.entries(ICONS).map(([kind, file]) => [kind, iconUrl(files.get(file)?.icon) ?? undefined]),
  );
  return { icons, maps };
}
