import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { dayTicks, dayTime, segments, ticks, type Point } from "@shared/chart";
import { colors, fonts } from "@/lib/theme";
import { Text } from "./Text";

const HEIGHT = 200;
const PAD = { top: 14, right: 12, bottom: 24, left: 46 };
const TONES = { gold: "#a87516", red: colors.stroke, blue: "#2f6fa8" };

export const dayLabel = (day: string | number, year = false) =>
  new Date(typeof day === "number" ? day : dayTime(day)).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });

const trim = (value: number) => String(Number(value.toFixed(2)));
const axisNumber = (value: number) => {
  const size = Math.abs(value);
  if (size >= 1_000_000) return `${trim(value / 1_000_000)}M`;
  return size >= 10_000 ? `${trim(value / 1000)}K` : Number(trim(value)).toLocaleString("en-US");
};

interface Props {
  label: string;
  points: Point[];
  tone: keyof typeof TONES;
  /** Divides the values for the axis, so coins can be read in gold. */
  unit?: number;
  /** These go inside a Text. */
  format(value: number): ReactNode;
  formatChange?(value: number): ReactNode;
}

/** Hold and slide over the line to read each day. */
export function LineChart({ label, points, tone, unit = 1, format, formatChange }: Props) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const values = points.map((point) => point.value / unit);
  const scale = ticks(Math.min(...values), Math.max(...values));
  const [low, high] = [scale[0]!, scale[scale.length - 1]!];
  const end = points[points.length - 1]!;
  const [first, last] = [dayTime(points[0]!.day), dayTime(end.day)];
  const inner = Math.max(0, width - PAD.left - PAD.right);
  const x = (time: number) => PAD.left + (last === first ? inner / 2 : ((time - first) / (last - first)) * inner);
  const y = (value: number) => HEIGHT - PAD.bottom - ((value - low) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom);
  const at = (point: Point) => `${x(dayTime(point.day)).toFixed(1)},${y(point.value / unit).toFixed(1)}`;

  const index = picked === null ? points.length - 1 : Math.min(picked, points.length - 1);
  const chosen = points[index]!;
  const previous = points[index - 1];

  const pick = (left: number) => {
    let best = 0;
    points.forEach((point, i) => {
      if (Math.abs(x(dayTime(point.day)) - left) < Math.abs(x(dayTime(points[best]!.day)) - left)) best = i;
    });
    setPicked(best);
  };
  // Only sideways, so the page still scrolls when you start on the chart.
  const slide = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onUpdate((e) => scheduleOnRN(pick, e.x));
  const tap = Gesture.Tap().onEnd((e) => scheduleOnRN(pick, e.x));
  const step = (by: number) => setPicked(Math.max(0, Math.min(points.length - 1, index + by)));

  return (
    <View>
      <View style={styles.reading} accessibilityLiveRegion="polite">
        <Text kind="strong">{dayLabel(chosen.day, true)}</Text>
        <Text>
          {format(chosen.value)}
          {previous && formatChange && (
            <Text kind="small">
              {"  "}
              {formatChange(chosen.value - previous.value)}
            </Text>
          )}
        </Text>
      </View>
      <GestureDetector gesture={Gesture.Race(slide, tap)}>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: HEIGHT }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${label}, ${dayLabel(points[0]!.day)} to ${dayLabel(end.day)}`}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
        >
          {width > 0 && (
            <Svg width={width} height={HEIGHT}>
              {scale.map((value) => (
                <Line
                  key={value}
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(value)}
                  y2={y(value)}
                  stroke={colors.line}
                  strokeWidth={1}
                />
              ))}
              {scale.map((value) => (
                <SvgText
                  key={value}
                  x={PAD.left - 7}
                  y={y(value) + 4}
                  textAnchor="end"
                  fontFamily={fonts.body}
                  fontSize={12.5}
                  fill={colors.soft}
                >
                  {axisNumber(value)}
                </SvgText>
              ))}
              {dayTicks(first, last, Math.max(2, Math.floor(inner / 80))).map((time) => (
                <SvgText
                  key={time}
                  x={x(time)}
                  y={HEIGHT - 5}
                  textAnchor={time === last && last !== first ? "end" : "middle"}
                  fontFamily={fonts.body}
                  fontSize={12.5}
                  fill={colors.soft}
                >
                  {dayLabel(time)}
                </SvgText>
              ))}
              {segments(points).map((part) => (
                <Path
                  key={part.points[0]!.day}
                  d={`M${part.points.map(at).join("L")}`}
                  fill="none"
                  stroke={TONES[tone]}
                  strokeWidth={2.4}
                  strokeLinejoin="round"
                  strokeOpacity={part.missed ? 0.35 : 1}
                />
              ))}
              {picked !== null && (
                <Line
                  x1={x(dayTime(chosen.day))}
                  x2={x(dayTime(chosen.day))}
                  y1={PAD.top}
                  y2={HEIGHT - PAD.bottom}
                  stroke={colors.edge}
                  strokeWidth={1}
                />
              )}
              <Circle
                cx={x(dayTime(chosen.day))}
                cy={y(chosen.value / unit)}
                r={5}
                fill={TONES[tone]}
                stroke={colors.card}
                strokeWidth={2}
              />
            </Svg>
          )}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  reading: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", minHeight: 24 },
});
