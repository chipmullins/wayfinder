import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { dayTicks, dayTime, segments, ticks, type Point } from "../lib/chart";

const HEIGHT = 220;
const PAD = { top: 14, right: 14, bottom: 26, left: 58 };

export const dayLabel = (day: string | number, year = false) =>
  new Date(typeof day === "number" ? day : dayTime(day)).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });

const axisNumber = (value: number) =>
  Math.abs(value) >= 10_000
    ? value.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 })
    : value.toLocaleString("en-US", { maximumFractionDigits: 2 });

interface Props {
  label: string;
  points: Point[];
  tone: "gold" | "red" | "blue";
  /** Divides the values for the axis, so coins can be read in gold. */
  unit?: number;
  format(value: number): ReactNode;
  formatChange(value: number): ReactNode;
}

export function LineChart({ label, points, tone, unit = 1, format, formatChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const values = points.map((point) => point.value / unit);
  const scale = ticks(Math.min(...values), Math.max(...values));
  const [low, high] = [scale[0]!, scale.at(-1)!];
  const first = dayTime(points[0]!.day);
  const last = dayTime(points.at(-1)!.day);
  const inner = Math.max(0, width - PAD.left - PAD.right);
  const x = (time: number) => PAD.left + (last === first ? inner / 2 : ((time - first) / (last - first)) * inner);
  const y = (value: number) => HEIGHT - PAD.bottom - ((value - low) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom);
  const at = (point: Point) => `${x(dayTime(point.day)).toFixed(1)},${y(point.value / unit).toFixed(1)}`;
  const line = (part: Point[]) => `M${part.map(at).join("L")}`;
  const floor = HEIGHT - PAD.bottom;

  const index = picked === null ? null : Math.min(picked, points.length - 1);
  const chosen = index === null ? null : points[index]!;
  const previous = index ? points[index - 1]! : null;

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const pointer = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    points.forEach((point, i) => {
      if (Math.abs(x(dayTime(point.day)) - pointer) < Math.abs(x(dayTime(points[best]!.day)) - pointer)) best = i;
    });
    setPicked(best);
  };
  const step = (e: KeyboardEvent) => {
    const now = index ?? points.length - 1;
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: points.length - 1 }[e.key];
    if (e.key === "Escape") setPicked(null);
    if (next === undefined) return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(points.length - 1, next)));
  };

  return (
    <div className={`chart ${tone}`} ref={box}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="img"
          aria-label={`${label}, ${dayLabel(points[0]!.day)} to ${dayLabel(points.at(-1)!.day)}. Use the arrow keys to read each day.`}
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setPicked(null)}
          onKeyDown={step}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && setPicked(points.length - 1)}
          onBlur={() => setPicked(null)}
        >
          {scale.map((value) => (
            <g key={value}>
              <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={y(value)} y2={y(value)} />
              <text x={PAD.left - 8} y={y(value)} dy="0.32em" textAnchor="end">
                {axisNumber(value)}
              </text>
            </g>
          ))}
          {dayTicks(first, last, Math.max(2, Math.floor(inner / 90))).map((time) => (
            <text key={time} x={x(time)} y={HEIGHT - 6} textAnchor={time === last && last !== first ? "end" : "middle"}>
              {dayLabel(time)}
            </text>
          ))}
          {segments(points).map((part) => (
            <path
              key={part.points[0]!.day}
              className={`chart-line ${part.missed ? "missed" : ""}`}
              d={line(part.points)}
            />
          ))}
          {chosen && (
            <line
              className="chart-cursor"
              x1={x(dayTime(chosen.day))}
              x2={x(dayTime(chosen.day))}
              y1={PAD.top}
              y2={floor}
            />
          )}
          {[points.at(-1)!, ...(chosen ? [chosen] : [])].map((point, i) => (
            <circle key={i} className="chart-dot" cx={x(dayTime(point.day))} cy={y(point.value / unit)} r="5" />
          ))}
        </svg>
      )}
      <div
        className="chart-tip"
        role="status"
        hidden={!chosen}
        style={chosen ? { left: Math.max(80, Math.min(width - 80, x(dayTime(chosen.day)))) } : undefined}
      >
        {chosen && (
          <>
            <strong>{format(chosen.value)}</strong>
            <span>{dayLabel(chosen.day, true)}</span>
            {previous && (
              <span>
                {formatChange(chosen.value - previous.value)} since {dayLabel(previous.day)}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
