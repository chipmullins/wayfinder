import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import {
  boxAround,
  fit,
  keepInside,
  nearest,
  toScreen,
  toWorld,
  zoomAt,
  type Box,
  type Size,
  type View,
} from "../lib/map";
import { MapPainter, Tiles, visibleKinds } from "../lib/paint";
import type { MapPlace, PlaceKind, Point, WorldMapData, ZoneMap } from "../lib/types";

export interface Pin {
  key: string;
  at: Point;
  content: ReactNode;
}
export interface MapHandle {
  goTo(target: Box | Point): void;
}

const REACH = 16;
const TAP = 6;
const CLOSE_UP = 0.3;

export function WorldMap({
  data,
  start,
  shown,
  pins,
  selected,
  onSelect,
  ref,
  children,
}: {
  data: WorldMapData;
  start: Box;
  shown: Set<PlaceKind>;
  pins: Pin[];
  selected: Point | null;
  onSelect(found: { map: ZoneMap; place: MapPlace } | null): void;
  ref: Ref<MapHandle>;
  children?: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const size = useRef<Size>({ width: 0, height: 0 });
  const painter = useRef<MapPainter | null>(null);
  const queued = useRef(0);
  const flight = useRef(0);
  const flying = useRef(false);
  const world = useMemo(() => boxAround(data.maps), [data.maps]);

  const icons = useMemo(() => {
    const images: Partial<Record<PlaceKind, HTMLImageElement>> = {};
    for (const [kind, src] of Object.entries(data.icons)) {
      const image = new Image();
      image.src = src;
      images[kind as PlaceKind] = image;
    }
    return images;
  }, [data.icons]);

  const latest = useRef({ shown, selected, pins, icons });
  latest.current = { shown, selected, pins, icons };

  const draw = () => {
    queued.current = 0;
    if (!view.current || !painter.current) return;
    const { pins, ...scene } = latest.current;
    painter.current.draw(
      { ...scene, view: view.current, size: size.current, pins: pins.map((pin) => pin.at), flying: flying.current },
      canvas.current!.width / size.current.width,
    );
    latest.current.pins.forEach((pin, i) => {
      const element = layer.current?.children[i] as HTMLElement | undefined;
      if (!element) return;
      const [x, y] = toScreen(view.current!, size.current, pin.at);
      element.style.transform = `translate(${x}px, ${y}px)`;
      element.hidden = x < 0 || y < 0 || x > size.current.width || y > size.current.height;
    });
  };
  const redraw = () => {
    if (!queued.current) queued.current = requestAnimationFrame(draw);
  };
  const smallest = () => fit(world, size.current).scale;
  const stop = () => {
    cancelAnimationFrame(flight.current);
    flying.current = false;
  };
  const move = (next: View) => {
    view.current = keepInside(next, world);
    redraw();
  };
  const zoom = (at: Point, factor: number) => move(zoomAt(view.current!, size.current, at, factor, smallest()));
  const zoomMiddle = (factor: number) => {
    stop();
    zoom([size.current.width / 2, size.current.height / 2], factor);
  };

  useImperativeHandle(ref, () => ({
    goTo(target) {
      stop();
      const from = view.current;
      if (!from) return;
      const to = Array.isArray(target)
        ? { x: target[0], y: target[1], scale: Math.max(from.scale, CLOSE_UP) }
        : fit(target, size.current);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return move(to);
      const began = performance.now();
      const step = (time: number) => {
        const t = Math.min(1, Math.max(0, (time - began) / 550));
        const ease = 1 - (1 - t) ** 3;
        const mix = (a: number, b: number) => a + (b - a) * ease;
        flying.current = t < 1;
        move({ x: mix(from.x, to.x), y: mix(from.y, to.y), scale: from.scale * (to.scale / from.scale) ** ease });
        if (t < 1) flight.current = requestAnimationFrame(step);
      };
      flight.current = requestAnimationFrame(step);
    },
  }));

  useLayoutEffect(() => {
    painter.current = new MapPainter(canvas.current!.getContext("2d")!, new Tiles(redraw), data.maps, boxAround);
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = frame.current!;
      if (!width || !height) return;
      size.current = { width, height };
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.current!.width = Math.round(width * ratio);
      canvas.current!.height = Math.round(height * ratio);
      view.current ??= fit(start, size.current);
      // Resizing clears the canvas, so paint again before the next frame is shown.
      draw();
    };
    resize();
    const watcher = new ResizeObserver(resize);
    watcher.observe(frame.current!);
    let open = true;
    const fonts = ['700 20px "Alegreya"', 'italic 500 14px "Alegreya"', '500 13px "Alegreya Sans"'];
    void Promise.allSettled(fonts.map((font) => document.fonts.load(font))).then(() => open && redraw());
    return () => {
      open = false;
      watcher.disconnect();
      stop();
      cancelAnimationFrame(queued.current);
      queued.current = 0;
    };
  }, [data.maps]);

  useEffect(() => {
    const images = Object.values(icons);
    images.forEach((image) => image.addEventListener("load", redraw));
    return () => images.forEach((image) => image.removeEventListener("load", redraw));
  }, [icons]);

  useLayoutEffect(redraw);

  useEffect(() => {
    const element = canvas.current!;
    // React's own wheel handler can't stop the page from scrolling.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stop();
      const lines = e.deltaMode === 1 ? 16 : 1;
      zoom([e.offsetX, e.offsetY], Math.exp(-Math.max(-150, Math.min(150, e.deltaY * lines)) * 0.002));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [world]);

  const fingers = useRef(new Map<number, Point>());
  const travelled = useRef(0);
  const at = (e: PointerEvent): Point => [e.nativeEvent.offsetX, e.nativeEvent.offsetY];

  const find = (point: Point) => {
    const kinds = visibleKinds(view.current!.scale, shown);
    const spot = toWorld(view.current!, size.current, point);
    const places = data.maps.flatMap((map) =>
      map.places.filter((place) => kinds.has(place.kind)).map((place) => ({ at: place.at, map, place })),
    );
    return nearest(places, spot, REACH / view.current!.scale);
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!fingers.current.size) travelled.current = 0;
    fingers.current.set(e.pointerId, at(e));
    // A second finger means a pinch, which should never count as a tap.
    if (fingers.current.size > 1) travelled.current = Infinity;
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const before = fingers.current.get(e.pointerId);
    const now = at(e);
    if (!before) {
      if (e.pointerType === "mouse") e.currentTarget.style.cursor = find(now) ? "pointer" : "";
      return;
    }
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    const { x, y, scale } = view.current!;
    if (other) {
      const gap = (p: Point) => Math.max(1, Math.hypot(p[0] - other[0], p[1] - other[1]));
      zoom([(now[0] + other[0]) / 2, (now[1] + other[1]) / 2], gap(now) / gap(before));
      return;
    }
    travelled.current += Math.hypot(now[0] - before[0], now[1] - before[1]);
    if (travelled.current < TAP) return;
    move({ x: x - (now[0] - before[0]) / scale, y: y - (now[1] - before[1]) / scale, scale });
  };
  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!fingers.current.delete(e.pointerId) || fingers.current.size || travelled.current >= TAP) return;
    if (e.type === "pointerup") onSelect(find(at(e)));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = 90 / view.current!.scale;
    const { x, y, scale } = view.current!;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => move({ x: x - step, y, scale }),
      ArrowRight: () => move({ x: x + step, y, scale }),
      ArrowUp: () => move({ x, y: y - step, scale }),
      ArrowDown: () => move({ x, y: y + step, scale }),
      "+": () => zoomMiddle(1.5),
      "=": () => zoomMiddle(1.5),
      "-": () => zoomMiddle(1 / 1.5),
    };
    if (e.ctrlKey || e.metaKey || !moves[e.key]) return;
    e.preventDefault();
    stop();
    moves[e.key]!();
  };

  return (
    <div className="world-map" ref={frame}>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label="Map of Tyria. Drag or use the arrow keys to move, plus and minus to zoom. Use the search above to find a place."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      />
      <div className="map-pins" ref={layer}>
        {pins.map((pin) => (
          <div key={pin.key}>{pin.content}</div>
        ))}
      </div>
      <div className="map-zoom">
        <button aria-label="Zoom in" onClick={() => zoomMiddle(1.6)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => zoomMiddle(1 / 1.6)}>
          −
        </button>
      </div>
      {children}
    </div>
  );
}
