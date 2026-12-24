import { Image } from "expo-image";
import { useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import {
  MAX_SCALE,
  boxAround,
  fit,
  nearest,
  tilesFor,
  toScreen,
  toWorld,
  type Box,
  type Size,
  type Tile,
  type View as MapView,
} from "@shared/map";
import type { MapPlace, PlaceKind, Point, WorldMapData, ZoneMap } from "@shared/types";
import { asset } from "@/lib/api";
import { iconSize, landsIn, landsOf, namesFor, visibleKinds, type Land } from "@/lib/mapNames";
import { colors, fonts } from "@/lib/theme";
import { Text } from "../Text";
import { Button } from "../ui";

export interface Pin {
  key: string;
  at: Point;
  label: string;
  content: ReactNode;
  onPress(): void;
}
export interface MapHandle {
  goTo(target: Box | Point): void;
}

/**
 * Everything sits on one big sheet, an eighth of the world's size, which is moved and scaled as a whole.
 * Markers and names are scaled back, so they keep their size.
 */
const SHEET = 1 / 8;
const WORLD = { width: 81_920 * SHEET, height: 114_688 * SHEET };
/** Finger-sized, since the markers themselves are small. */
const REACH = 24;
const CLOSE_UP = 0.3;
/** How far you can move or zoom before what's drawn is worked out again. */
const MOVED = 0.2;
const ZOOMED = 1.12;
/** Draws a bit more than fits, so there's something there when you start to move. */
const EXTRA = 1.45;

/** The whole world, very roughly, so there's always something to show while the sharp tiles load. */
const ROUGH: Tile[] = Array.from({ length: 35 }, (_, i) => ({
  zoom: 1,
  x: i % 5,
  y: Math.floor(i / 5),
  span: 256 * 2 ** 6,
}));

export function WorldMap(props: MapProps) {
  const [size, setSize] = useState<Size | null>(null);
  return (
    <View
      style={styles.frame}
      onLayout={({ nativeEvent: { layout } }) => {
        const { width, height } = layout;
        if (width && height && (width !== size?.width || height !== size.height)) setSize({ width, height });
      }}
    >
      {size && <Sheet {...props} size={size} />}
    </View>
  );
}

interface MapProps {
  data: WorldMapData;
  start: Box;
  shown: Set<PlaceKind>;
  pins: Pin[];
  selected: Point | null;
  onSelect(found: { map: ZoneMap; place: MapPlace } | null): void;
  ref: Ref<MapHandle>;
  /** Extra buttons above the zoom buttons. */
  buttons?: ReactNode;
}

function Sheet({ data, start, shown, pins, selected, onSelect, ref, size, buttons }: MapProps & { size: Size }) {
  const world = useMemo(() => boxAround(data.maps), [data.maps]);
  const lands = useMemo(() => landsOf(data.maps), [data.maps]);
  const smallest = fit(world, size).scale;
  const [first] = useState(() => fit(start, size));
  const [view, setView] = useState(first);

  const x = useSharedValue(first.x);
  const y = useSharedValue(first.y);
  const scale = useSharedValue(first.scale);
  const drawn = useSharedValue(first);

  useAnimatedReaction(
    () => ({ x: x.get(), y: y.get(), scale: scale.get() }),
    (now) => {
      const last = drawn.get();
      const moved = Math.max(Math.abs(now.x - last.x) / size.width, Math.abs(now.y - last.y) / size.height) * now.scale;
      const zoomed = Math.max(now.scale / last.scale, last.scale / now.scale);
      if (moved < MOVED && zoomed < ZOOMED) return;
      drawn.set(now);
      scheduleOnRN(setView, now);
    },
  );

  const stop = () => {
    "worklet";
    cancelAnimation(x);
    cancelAnimation(y);
    cancelAnimation(scale);
  };
  const between = (low: number, value: number, high: number) => {
    "worklet";
    return Math.max(low, Math.min(high, value));
  };
  /** Zooms while keeping whatever is under the given point where it is. */
  const zoomTo = (next: number, atX: number, atY: number) => {
    "worklet";
    const from = scale.get();
    const to = between(smallest, next, MAX_SCALE);
    const [dx, dy] = [atX - size.width / 2, atY - size.height / 2];
    x.set(between(world.left, x.get() + dx / from - dx / to, world.right));
    y.set(between(world.top, y.get() + dy / from - dy / to, world.bottom));
    scale.set(to);
  };
  const flyTo = (to: MapView) => {
    stop();
    const how = { duration: 550, easing: Easing.out(Easing.cubic) };
    x.set(withTiming(between(world.left, to.x, world.right), how));
    y.set(withTiming(between(world.top, to.y, world.bottom), how));
    scale.set(withTiming(between(smallest, to.scale, MAX_SCALE), how));
  };
  const zoomBy = (factor: number) => flyTo({ x: x.get(), y: y.get(), scale: scale.get() * factor });

  useImperativeHandle(ref, () => ({
    goTo: (target) =>
      flyTo(
        Array.isArray(target)
          ? { x: target[0], y: target[1], scale: Math.max(scale.get(), CLOSE_UP) }
          : fit(target, size),
      ),
  }));

  const select = (at: Point) => {
    const now = { x: x.get(), y: y.get(), scale: scale.get() };
    const pin = pins.find((p) => {
      const [px, py] = toScreen(now, size, p.at);
      return Math.abs(at[0] - px) < 36 && at[1] < py + 8 && at[1] > py - 48;
    });
    if (pin) return pin.onPress();
    const kinds = visibleKinds(now.scale, shown);
    const places = landsIn(lands, now, size).flatMap(({ map }) =>
      map.places.filter((place) => kinds.has(place.kind)).map((place) => ({ at: place.at, map, place })),
    );
    onSelect(nearest(places, toWorld(now, size, at), REACH / now.scale));
  };

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onBegin(stop)
    .onChange((e) => {
      x.set(between(world.left, x.get() - e.changeX / scale.get(), world.right));
      y.set(between(world.top, y.get() - e.changeY / scale.get(), world.bottom));
    })
    .onEnd((e) => {
      x.set(withDecay({ velocity: -e.velocityX / scale.get(), clamp: [world.left, world.right] }));
      y.set(withDecay({ velocity: -e.velocityY / scale.get(), clamp: [world.top, world.bottom] }));
    });
  const pinch = Gesture.Pinch().onChange((e) => {
    zoomTo(scale.get() * e.scaleChange, e.focalX, e.focalY);
  });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      const to = Math.min(MAX_SCALE, scale.get() * 2);
      const from = scale.get();
      const [dx, dy] = [e.x - size.width / 2, e.y - size.height / 2];
      x.set(withTiming(between(world.left, x.get() + dx / from - dx / to, world.right)));
      y.set(withTiming(between(world.top, y.get() + dy / from - dy / to, world.bottom)));
      scale.set(withTiming(to));
    });
  const once = Gesture.Tap().onEnd((e) => scheduleOnRN(select, [e.x, e.y]));
  const gesture = Gesture.Race(Gesture.Simultaneous(pan, pinch), Gesture.Exclusive(twice, once));

  const sheet = useAnimatedStyle(() => {
    const zoom = scale.get();
    return {
      transform: [
        { translateX: size.width / 2 - x.get() * zoom },
        { translateY: size.height / 2 - y.get() * zoom },
        { scale: zoom / SHEET },
      ],
    };
  });
  const ownSize = useAnimatedStyle(() => ({ transform: [{ scale: SHEET / scale.get() }] }));

  const around = { width: size.width * EXTRA, height: size.height * EXTRA };
  const near = landsIn(lands, view, around);
  const kinds = visibleKinds(view.scale, shown);
  const side = iconSize(view.scale);
  const places = near.flatMap(({ map }) => {
    const reach = [around.width / 2 / view.scale, around.height / 2 / view.scale] as const;
    return map.places
      .map((place, i) => ({ key: `${map.id}-${i}`, place }))
      .filter(
        ({ place: { kind, at } }) =>
          kinds.has(kind) && Math.abs(at[0] - view.x) < reach[0] && Math.abs(at[1] - view.y) < reach[1],
      );
  });

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View
          style={StyleSheet.absoluteFill}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Map of Tyria. Use the search above to find a place."
        >
          <Animated.View style={[styles.sheet, sheet]}>
            <Tiles tiles={ROUGH} />
            <SharpTiles tiles={tilesFor(view, around, 2)} />
            {near.map((land) => land.outline && <Outline key={land.map.id} land={land} scale={view.scale} />)}
            {places.map(({ key, place }) => (
              <Animated.View key={key} style={[spot(place.at, side), ownSize]}>
                <Marker place={place} icon={data.icons[place.kind]} side={side} />
              </Animated.View>
            ))}
            {selected && (
              <Animated.View style={[spot(selected, side * 1.7), ownSize]}>
                <View style={styles.ring}>
                  <View style={styles.innerRing} />
                </View>
              </Animated.View>
            )}
            {namesFor(lands, near, view, around, shown).map(({ key, at, text, detail, kind, size: fontSize }) => (
              <Animated.View key={key} style={[spot(at, 260), ownSize]}>
                <Text
                  maxFontSizeMultiplier={1}
                  style={[
                    styles.name,
                    { fontSize, lineHeight: fontSize * 1.2 },
                    kind === "region" && { color: "#ffe7a8" },
                    kind === "sector" && { color: "#f6ead0", fontFamily: fonts.medium, fontStyle: "italic" },
                  ]}
                >
                  {text}
                </Text>
                {!!detail && (
                  <Text maxFontSizeMultiplier={1} style={[styles.name, styles.detail]}>
                    {detail}
                  </Text>
                )}
              </Animated.View>
            ))}
            {pins.map((pin) => (
              <Animated.View
                key={pin.key}
                style={[spot(pin.at, 100), ownSize]}
                accessible
                accessibilityRole="button"
                accessibilityLabel={pin.label}
                onAccessibilityTap={pin.onPress}
              >
                <View style={styles.pin}>{pin.content}</View>
              </Animated.View>
            ))}
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={styles.buttons}>
        {buttons}
        <Button label="Zoom in" onPress={() => zoomBy(1.6)} style={styles.button}>
          +
        </Button>
        <Button label="Zoom out" onPress={() => zoomBy(1 / 1.6)} style={styles.button}>
          −
        </Button>
      </View>
    </>
  );
}

/** A square around a point on the sheet. */
const spot = ([x, y]: Point, side: number) =>
  ({
    position: "absolute",
    left: x * SHEET - side / 2,
    top: y * SHEET - side / 2,
    width: side,
    height: side,
    alignItems: "center",
    justifyContent: "center",
  }) as const;

const Tiles = ({ tiles }: { tiles: Tile[] }) =>
  tiles.map(({ zoom, x, y, span }) => {
    const side = span * SHEET;
    return (
      <Image
        key={`${zoom}/${x}/${y}`}
        source={asset(`/tiles/${zoom}/${x}/${y}.jpg`)}
        // The sheet is scaled up afterwards, so keep every pixel, and overlap a little to hide the seams.
        allowDownscaling={false}
        cachePolicy="memory-disk"
        contentFit="fill"
        style={{ position: "absolute", left: x * side, top: y * side, width: side * 1.004, height: side * 1.004 }}
      />
    );
  });

/** Keeps the tiles of the last zoom level underneath until the new ones have loaded. */
function SharpTiles({ tiles }: { tiles: Tile[] }) {
  const [layers, setLayers] = useState<{ tiles: Tile[]; under: Tile[] }>({ tiles, under: [] });
  const key = (list: Tile[]) => list.map((t) => `${t.zoom}/${t.x}/${t.y}`).join();
  if (key(tiles) !== key(layers.tiles))
    setLayers({ tiles, under: tiles[0]?.zoom === layers.tiles[0]?.zoom ? layers.under : layers.tiles });
  return <Tiles tiles={[...layers.under, ...layers.tiles]} />;
}

function Outline({ land: { box, outline }, scale }: { land: Land; scale: number }) {
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  return (
    <Svg
      width={width * SHEET}
      height={height * SHEET}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: "absolute", left: box.left * SHEET, top: box.top * SHEET }}
    >
      <Path
        d={outline!}
        fill="rgba(255,244,214,0.1)"
        stroke="rgba(255,244,214,0.55)"
        strokeWidth={1.5 / scale}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function Marker({ place, icon, side }: { place: MapPlace; icon: string | undefined; side: number }) {
  if (icon) return <Image source={asset(icon)} style={{ width: side, height: side }} />;
  return <View style={[styles.diamond, place.kind === "mastery" && { backgroundColor: colors.green }]} />;
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: "hidden", backgroundColor: "#061a22" },
  sheet: { position: "absolute", left: 0, top: 0, ...WORLD, transformOrigin: "0 0" },
  name: {
    width: 260,
    textAlign: "center",
    fontFamily: fonts.title,
    color: colors.card,
    textShadowColor: "rgba(12,10,8,0.95)",
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  detail: { position: "absolute", top: 142, fontFamily: fonts.bold, fontSize: 13, lineHeight: 16 },
  ring: { width: "100%", height: "100%", borderRadius: 99, borderWidth: 5, borderColor: colors.card },
  innerRing: { flex: 1, margin: -4, borderRadius: 99, borderWidth: 3, borderColor: colors.red },
  pin: { position: "absolute", bottom: 50, left: 0, right: 0, alignItems: "center" },
  diamond: {
    width: 11,
    height: 11,
    borderWidth: 1.5,
    borderColor: colors.card,
    backgroundColor: colors.plum,
    transform: [{ rotate: "45deg" }],
  },
  buttons: { position: "absolute", right: 14, bottom: 26, gap: 10 },
  button: { width: 46, paddingHorizontal: 0 },
});
