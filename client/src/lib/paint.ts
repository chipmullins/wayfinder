import { KINDS, tilesFor, toScreen, type Box, type Size, type View } from "./map";
import type { MapPlace, PlaceKind, Point, ZoneMap } from "./types";

/** Released after ArenaNet last redrew the map tiles, so their areas get an outline instead. */
const NOT_DRAWN = new Set(["Eternity's Garden", "Leyspring Hollows"]);
const SEA = "#061a22";
const KEEP = 500;

/** Loads map tiles as they're needed and forgets the ones that haven't been on screen for a while. */
export class Tiles {
  private readonly images = new Map<string, HTMLImageElement>();

  /** The whole world, very roughly, so there's always something to show while the sharp tiles load. */
  private readonly rough = new Map<string, HTMLImageElement>();

  constructor(private readonly onLoad: () => void) {
    for (let x = 0; x < 5; x++) for (let y = 0; y < 7; y++) this.rough.set(`1/${x}/${y}`, this.fetch(`1/${x}/${y}`));
  }

  private fetch(key: string) {
    const image = new Image();
    image.onload = this.onLoad;
    // Gone from the list after a while, so a hiccup doesn't leave a hole for the rest of the visit.
    image.onerror = () => setTimeout(() => this.images.delete(key), 30_000);
    image.src = `/tiles/${key}.jpg`;
    return image;
  }

  get(zoom: number, x: number, y: number, load = true): HTMLImageElement | null {
    const key = `${zoom}/${x}/${y}`;
    let image = this.rough.get(key) ?? this.images.get(key);
    if (this.images.has(key) && image) {
      // Moves it to the end, so the front of the list is what was used longest ago.
      this.images.delete(key);
      this.images.set(key, image);
    } else if (load) {
      image = this.fetch(key);
      this.images.set(key, image);
      if (this.images.size > KEEP) this.images.delete(this.images.keys().next().value!);
    }
    return image?.complete && image.naturalWidth ? image : null;
  }
}

interface Land {
  map: ZoneMap;
  box: Box;
  outline: Path2D | null;
}
interface Name {
  text: string;
  /** Where the name can go, best spot first. */
  spots: Point[];
}

export interface Scene {
  view: View;
  size: Size;
  shown: Set<PlaceKind>;
  icons: Partial<Record<PlaceKind, HTMLImageElement>>;
  selected: Point | null;
  /** Spots that are covered by an event pin. */
  pins: Point[];
  /** On its way somewhere else, so tiles along the route aren't worth loading. */
  flying: boolean;
}

/** Icons shrink a little when a lot of the map is in view. */
const iconSize = (scale: number) => Math.round(Math.max(18, Math.min(30, 14 + scale * 45)));

export const visibleKinds = (scale: number, shown: Set<PlaceKind>) =>
  new Set(KINDS.filter(({ kind, from }) => shown.has(kind) && scale >= from).map(({ kind }) => kind));

export class MapPainter {
  private readonly lands: Land[];
  private readonly regions: Name[];

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly tiles: Tiles,
    maps: ZoneMap[],
    boxOf: (maps: ZoneMap[]) => Box,
  ) {
    this.lands = maps.map((map) => ({
      map,
      box: boxOf([map]),
      outline: NOT_DRAWN.has(map.name) ? outlineOf(map) : null,
    }));
    this.regions = [...new Set(maps.map((map) => map.region))].map((text) => {
      const spots = this.lands.filter((land) => land.map.region === text).map((land) => middle(land.box));
      const at: Point = [average(spots.map((p) => p[0])), average(spots.map((p) => p[1]))];
      // Some regions are scattered, so the name goes on one of their maps instead of in between.
      return { text, spots: spots.sort((a, b) => distance(a, at) - distance(b, at)) };
    });
  }

  draw(scene: Scene, ratio: number) {
    const { ctx } = this;
    const { view, size } = scene;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, size.width, size.height);
    this.ground(scene, ratio);

    const taken: Box[] = scene.pins.map((at) => {
      const [x, y] = toScreen(view, size, at);
      return { left: x - 20, right: x + 20, top: y - 50, bottom: y };
    });
    const lands = this.inView(view, size);
    this.outlines(lands, view, size, ratio);
    this.places(lands, scene, taken);
    this.names(lands, scene, taken);
  }

  private inView(view: View, size: Size) {
    const across = size.width / 2 / view.scale;
    const down = size.height / 2 / view.scale;
    return this.lands.filter(
      ({ box }) =>
        box.right > view.x - across &&
        box.left < view.x + across &&
        box.bottom > view.y - down &&
        box.top < view.y + down,
    );
  }

  private ground({ view, size, flying }: Scene, ratio: number) {
    const { ctx } = this;
    const snap = (n: number) => Math.round(n * ratio) / ratio;
    for (const { zoom, x, y, span } of tilesFor(view, size, ratio)) {
      const [left, top] = toScreen(view, size, [x * span, y * span]).map(snap) as Point;
      const [right, bottom] = toScreen(view, size, [(x + 1) * span, (y + 1) * span]).map(snap) as Point;
      const image = this.tiles.get(zoom, x, y, !flying);
      if (image) {
        ctx.drawImage(image, left, top, right - left, bottom - top);
        continue;
      }
      // Until it arrives, stretch the matching corner of a rougher tile that's already here.
      for (let up = 1; up <= zoom; up++) {
        const parts = 2 ** up;
        const rough = this.tiles.get(zoom - up, Math.floor(x / parts), Math.floor(y / parts), false);
        if (!rough) continue;
        const side = 256 / parts;
        ctx.drawImage(rough, (x % parts) * side, (y % parts) * side, side, side, left, top, right - left, bottom - top);
        break;
      }
    }
  }

  private outlines(lands: Land[], view: View, size: Size, ratio: number) {
    const { ctx } = this;
    const [x, y] = toScreen(view, size, [0, 0]);
    ctx.setTransform(view.scale * ratio, 0, 0, view.scale * ratio, x * ratio, y * ratio);
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.5 / view.scale;
    ctx.strokeStyle = "rgb(255 244 214 / 0.55)";
    ctx.fillStyle = "rgb(255 244 214 / 0.1)";
    for (const { outline } of lands) {
      if (!outline) continue;
      ctx.fill(outline);
      ctx.stroke(outline);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private places(lands: Land[], { view, size, shown, icons, selected }: Scene, taken: Box[]) {
    const { ctx } = this;
    const kinds = visibleKinds(view.scale, shown);
    const side = iconSize(view.scale);
    // Least important first, so waypoints and entrances end up on top.
    for (const { kind } of [...KINDS].reverse()) {
      if (!kinds.has(kind)) continue;
      for (const { map } of lands) {
        for (const place of map.places) {
          if (place.kind !== kind) continue;
          const [x, y] = toScreen(view, size, place.at);
          if (x < -side || y < -side || x > size.width + side || y > size.height + side) continue;
          this.mark(place, x, y, side, icons[kind]);
          if (kind === "waypoint" || kind === "dungeon" || kind === "raid") {
            const half = side / 2;
            taken.push({ left: x - half, top: y - half, right: x + half, bottom: y + half });
          }
        }
      }
    }
    if (selected) {
      const [x, y] = toScreen(view, size, selected);
      ctx.beginPath();
      ctx.arc(x, y, side * 0.8, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#fffcf5";
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#8e2a1e";
      ctx.stroke();
    }
  }

  private mark(place: MapPlace, x: number, y: number, side: number, icon: HTMLImageElement | undefined) {
    const { ctx } = this;
    if (icon?.complete && icon.naturalWidth) {
      ctx.drawImage(icon, x - side / 2, y - side / 2, side, side);
      return;
    }
    const reach = side * 0.3;
    ctx.beginPath();
    ctx.moveTo(x, y - reach);
    ctx.lineTo(x + reach, y);
    ctx.lineTo(x, y + reach);
    ctx.lineTo(x - reach, y);
    ctx.closePath();
    ctx.fillStyle = place.kind === "mastery" ? "#1f7a3a" : "#5e2433";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fffcf5";
    ctx.stroke();
  }

  private names(lands: Land[], { view, size }: Scene, taken: Box[]) {
    const { scale } = view;
    const write = (names: Name[], font: string, height: number, color: string, detail?: (i: number) => string) => {
      const { ctx } = this;
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      names.forEach(({ text, spots }, i) => {
        const half = ctx.measureText(text).width / 2 + 3;
        const tall = height / 2 + 2;
        const free = spots
          .map((spot) => toScreen(view, size, spot))
          .find(
            ([x, y]) =>
              x + half > 0 &&
              x - half < size.width &&
              y + tall > 0 &&
              y - tall < size.height &&
              !taken.some((t) => t.left < x + half && t.right > x - half && t.top < y + tall && t.bottom > y - tall),
          );
        if (!free) return;
        const [x, y] = free;
        const box = { left: x - half, right: x + half, top: y - tall, bottom: y + tall };
        taken.push(box);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgb(12 10 8 / 0.8)";
        ctx.fillStyle = color;
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
        const extra = detail?.(i);
        if (extra) {
          ctx.font = '700 13px "Alegreya Sans", sans-serif';
          ctx.strokeText(extra, x, y + height * 0.8);
          ctx.fillText(extra, x, y + height * 0.8);
          ctx.font = font;
          taken.push({ ...box, top: box.bottom, bottom: box.bottom + 14 });
        }
      });
    };
    if (scale < 0.045) write(this.regions, '700 21px "Alegreya", serif', 22, "#ffe7a8");
    if (scale >= 0.02) {
      const roomy = scale > 0.07;
      const font = `700 ${roomy ? 22 : scale > 0.035 ? 16 : 14}px "Alegreya", serif`;
      const names = lands.map(({ map, box }) => ({ text: map.name, spots: nameSpots(box) }));
      write(names, font, roomy ? 22 : 15, "#fffcf5", (i) => (roomy ? levelRange(lands[i]!.map) : ""));
    }
    if (scale > 0.2) {
      const sectors = lands.flatMap(({ map }) => map.sectors.map(({ name, at }) => ({ text: name, spots: [at] })));
      write(sectors, 'italic 500 15px "Alegreya", serif', 15, "#f6ead0");
    }
  }
}

export const levelRange = ({ levels: [min, max] }: ZoneMap) =>
  !max ? "" : min === max || min === 0 ? `Level ${max}` : `Level ${min} to ${max}`;

function outlineOf(map: ZoneMap): Path2D {
  const path = new Path2D();
  for (const { outline } of map.sectors) {
    outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  }
  return path;
}

const middle = (box: Box): Point => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
/** The middle, or a bit above or below it when a marker is in the way. */
const nameSpots = (box: Box) =>
  [0, -0.12, 0.12, -0.24, 0.24].map((shift): Point => {
    const [x, y] = middle(box);
    return [x, y + (box.bottom - box.top) * shift];
  });
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
