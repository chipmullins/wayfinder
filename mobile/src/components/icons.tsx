import type { ReactNode } from "react";
import Svg, { Circle, Path } from "react-native-svg";
import { colors } from "@/lib/theme";

interface Props {
  size?: number;
  color?: string;
}

const line = (draw: ReactNode, usual = 25) =>
  function LineIcon({ size = usual, color = colors.dark }: Props) {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {draw}
      </Svg>
    );
  };

export const SearchIcon = line(
  <>
    <Circle cx="10.5" cy="10.5" r="6.5" />
    <Path d="M15.5 15.5L21 21" />
  </>,
);
export const BellIcon = line(
  <>
    <Path d="M5 17.5c1.6-1.6 1.6-3.8 1.6-7A5.4 5.4 0 0 1 12 5a5.4 5.4 0 0 1 5.4 5.5c0 3.2 0 5.4 1.6 7Z" />
    <Path d="M10 20.5a2.2 2.2 0 0 0 4 0M12 5V3" />
  </>,
);
export const BackIcon = line(<Path d="M15 5l-7 7 7 7" />);
export const CloseIcon = line(<Path d="M6 6l12 12M18 6L6 18" />);
export const CheckIcon = line(<Path d="M5 12.5l4.5 4.5L19 7.5" />, 22);
export const LayersIcon = line(<Path d="M12 4l9 5-9 5-9-5ZM3.5 13.5L12 18l8.5-4.5" />);
const Chevron = line(<Path d="M9 6l6 6-6 6" />, 18);
export const ChevronIcon = () => <Chevron color="#8a6a2c" />;
const Down = line(<Path d="M6 9l6 6 6-6" />, 18);
export const DownIcon = ({ color = "#8a6a2c" }: Props) => <Down color={color} />;

export const TodayIcon = line(
  <>
    <Circle cx="12" cy="12" r="4.2" />
    <Path d="M12 2.5v2.7M12 18.8v2.7M2.5 12h2.7M18.8 12h2.7M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" />
  </>,
  26,
);
export const EventsIcon = line(
  <>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M12 6.5V12l4 2.5" />
  </>,
  26,
);
export const MapIcon = line(<Path d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5ZM9 3.5V18M15 6v14.5" />, 26);
export const TradeIcon = line(
  <Path d="M12 3v17M7 20.5h10M4 7l8-1.5L20 7M4 7l-2.5 6.5a2.7 2.7 0 0 0 5 0ZM20 7l-2.5 6.5a2.7 2.7 0 0 0 5 0Z" />,
  26,
);
export const AccountIcon = line(
  <>
    <Circle cx="12" cy="8" r="4.3" />
    <Path d="M3.8 20.5c.8-4.3 4-6.5 8.2-6.5s7.4 2.2 8.2 6.5" />
  </>,
  26,
);

export const StarIcon = ({ filled }: { filled: boolean }) => (
  <Svg
    width={24}
    height={24}
    viewBox="0 0 24 24"
    fill={filled ? "#d39a2c" : "none"}
    stroke={filled ? colors.gold : "#8a6a2c"}
    strokeWidth={1.8}
  >
    <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
  </Svg>
);

export const Tick = ({ done, size = 21 }: { done: boolean; size?: number }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={done ? "#d4eddb" : "none"}
    stroke={done ? colors.green : "#9c8c6f"}
    strokeWidth={2}
  >
    <Circle cx="12" cy="12" r="10" />
    {done && <Path d="M7 12l3.5 3.5L17 9" fill="none" />}
  </Svg>
);

export const Logo = ({ size = 34 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64">
    <Path d="M14 10 22 36 6 62 5 36Z" fill="#8e2a1e" />
    <Path d="M14 10 22 36 6 62Z" fill="#c8553d" />
    <Path d="M14 10 32 40 32 62 22 36Z" fill="#8e2a1e" />
    <Path d="M50 10 42 36 58 62 59 36Z" fill="#8e2a1e" />
    <Path d="M50 10 42 36 58 62Z" fill="#c8553d" />
    <Path d="M50 10 32 40 32 62 42 36Z" fill="#8e2a1e" />
    <Path d="M32 2 39 20 32 36 25 20Z" fill="#e0a458" />
    <Path d="M32 2 39 20 32 36Z" fill="#a8690f" />
  </Svg>
);

export const ChestIcon = line(<Path d="M3 11h18v8.5H3ZM3 11c0-4 1.8-6 4.5-6h9c2.7 0 4.5 2 4.5 6M10 9.5h4v5h-4Z" />);
export const CoinIcon = line(
  <>
    <Circle cx="12" cy="12" r="8.5" />
    <Path d="M12 7.5l3 4.5-3 4.5L9 12Z" />
  </>,
);
export const PeopleIcon = line(
  <>
    <Circle cx="9" cy="8.5" r="3.5" />
    <Path d="M2.5 19.5c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.500M15.5 5.300a3.5 3.5 0 0 1 0 6.400M18 14.600c2 .8 3.2 2.5 3.5 4.9" />
  </>,
);
export const GoalIcon = line(<Path d="M6 21V4M6 4.500c4-2.5 7 2.5 12 0v9c-5 2.5-8-2.5-12 0" />);
export const TrophyIcon = line(
  <Path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5.500H3.500c0 3 1.3 4.8 3.9 5M17 5.500h3.500c0 3-1.3 4.8-3.9 5M12 14v3.500M8 20.500h8M9.5 17.500h5" />,
);
export const ChartIcon = line(<Path d="M3.5 4v16h17M7 15l4-5 3.5 3L20 6.5" />);
export const CakeIcon = line(
  <Path d="M4 20h16M5 20v-7.500h14V20M5 15.500c1.8 1.6 3.5 1.6 5 0s3-1.6 4.5 0 3 1.6 4.5 0M12 12.500V8.500M12 5.500V4" />,
);
export const KeyIcon = line(
  <>
    <Circle cx="8" cy="15.5" r="4.5" />
    <Path d="M11.3 12.300L20 3.500M16.5 7l3 3" />
  </>,
);
