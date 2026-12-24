import { Image } from "expo-image";
import { router } from "expo-router";
import { useContext, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Path, Polygon, Stop } from "react-native-svg";
import stroke from "@assets/stroke.png";
import worn from "@assets/stroke-worn.png";
import { roughly } from "@shared/format";
import { SelectedAccount } from "@/lib/api";
import { useSentAlerts } from "@/lib/alerts";
import { showSheet } from "@/lib/overlay";
import { usePrefs } from "@/lib/prefs";
import { colors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";
import { AccountMenu } from "./AccountMenu";
import { BackIcon, BellIcon, Logo, SearchIcon } from "./icons";
import { Text } from "./Text";

const DAY = 86_400_000;
const RIBBON = 80;

const IconButton = ({ label, onPress, children }: { label: string; onPress(): void; children: ReactNode }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.5 }]}
  >
    {children}
  </Pressable>
);

function Ribbon({ tone, height, children }: { tone: "red" | "green"; height: number; children: ReactNode }) {
  const color = tone === "red" ? colors.red : "#2f5d34";
  const cut = `0,0 ${RIBBON},0 ${RIBBON},${height} ${RIBBON / 2},${height - 13} 0,${height}`;
  return (
    <View style={{ width: RIBBON, height, justifyContent: "flex-end", alignItems: "center", paddingBottom: 21 }}>
      <Svg width={RIBBON} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={tone} x1="0" x2="1" y1="0" y2="0">
            <Stop offset="0" stopColor="#000" stopOpacity="0.22" />
            <Stop offset="0.14" stopColor="#000" stopOpacity="0" />
            <Stop offset="0.86" stopColor="#000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.22" />
          </LinearGradient>
        </Defs>
        <Polygon points={cut} fill={color} />
        <Polygon points={cut} fill={`url(#${tone})`} />
      </Svg>
      {children}
    </View>
  );
}

const useTimeLeft = () => DAY - (useNow(30_000) % DAY);

/** Time until the daily reset, over a brushstroke that wears away as the day runs out. */
function ResetClock() {
  const left = useTimeLeft();
  return (
    <View accessible accessibilityLabel={`${roughly(left)} until daily reset`} style={{ marginTop: 3 }}>
      <Text kind="heading" color={colors.dark} style={{ fontSize: 17, lineHeight: 20 }}>
        {roughly(left)}
      </Text>
      <View style={{ width: 148, height: 11, marginLeft: -4, marginTop: -1 }}>
        <Image source={worn} style={styles.stroke} contentFit="fill" />
        <View style={{ width: 148 * (left / DAY), height: 18, overflow: "hidden", top: -3 }}>
          <Image source={stroke} style={[styles.stroke, { top: 0 }]} contentFit="fill" />
        </View>
      </View>
      <Text kind="small" color="#3a332a">
        until daily reset
      </Text>
    </View>
  );
}

function ResetRibbon({ height }: { height: number }) {
  const left = roughly(useTimeLeft());
  return (
    <View accessible accessibilityLabel={`${left} until daily reset`} style={{ marginRight: 6 }}>
      <Ribbon tone="green" height={height}>
        <Text kind="heading" color={colors.ribbon} style={{ fontSize: 17, lineHeight: 21 }}>
          {left}
        </Text>
        <Text kind="small" color={colors.card} style={{ fontSize: 13, lineHeight: 16, textAlign: "center" }}>
          until reset
        </Text>
      </Ribbon>
    </View>
  );
}

function AccountRibbon({ height }: { height: number }) {
  const account = useContext(SelectedAccount)?.account;
  if (!account) return null;
  const dot = account.name.lastIndexOf(".");
  const [name, digits] = dot > 0 ? [account.name.slice(0, dot), account.name.slice(dot)] : [account.name, ""];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, account menu`}
      onPress={() => showSheet("Account menu", <AccountMenu />)}
    >
      <Ribbon tone="red" height={height}>
        <Text
          kind="heading"
          color={colors.ribbon}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          style={{ fontSize: 18, lineHeight: 22, width: RIBBON - 10, textAlign: "center" }}
        >
          {name}
        </Text>
        <Text kind="small" color={colors.card} maxFontSizeMultiplier={1} style={{ fontSize: 13.5, lineHeight: 17 }}>
          {digits}
        </Text>
        <Svg width={12} height={8} viewBox="0 0 12 8" style={{ marginTop: 3 }}>
          <Path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke={colors.card} strokeWidth={2} />
        </Svg>
      </Ribbon>
    </Pressable>
  );
}

/** The top of the five main screens. */
export function MainHeader({ title, logo }: { title: string; logo?: boolean }) {
  const { top } = useSafeAreaInsets();
  const ribbons = usePrefs().reset === "ribbon";
  const signedIn = Boolean(useContext(SelectedAccount));
  const unread = useSentAlerts().data?.unread ?? 0;
  const height = top + 84;
  const buttons = signedIn && (
    <View style={{ flexDirection: "row" }}>
      <IconButton label="Search" onPress={() => router.push("/search")}>
        <SearchIcon />
      </IconButton>
      <IconButton label={unread ? `Alerts, ${unread} new` : "Alerts"} onPress={() => router.push("/alerts")}>
        <BellIcon />
        {unread > 0 && <View style={styles.dot} />}
      </IconButton>
    </View>
  );
  return (
    <View style={[styles.main, { paddingTop: top + 6 }]}>
      <View style={{ flex: 1, minWidth: 0, minHeight: 76 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {logo && <Logo />}
          <Text
            kind="title"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ flexShrink: 1 }}
          >
            {title}
          </Text>
        </View>
        {/* Two ribbons leave no room for the buttons next to the title. */}
        {ribbons ? <View style={{ marginLeft: -10, marginTop: 2 }}>{buttons}</View> : <ResetClock />}
      </View>
      {!ribbons && buttons}
      <View style={{ marginTop: -(top + 6), marginBottom: -30, marginLeft: 6, flexDirection: "row" }}>
        {ribbons && <ResetRibbon height={height} />}
        <AccountRibbon height={height + 6} />
      </View>
    </View>
  );
}

/** The top of every other screen, with a way back. */
export function SubHeader({
  title,
  note,
  right,
  back = true,
}: {
  title: string;
  note?: string | null;
  right?: ReactNode;
  back?: boolean;
}) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.sub, { paddingTop: top + 6 }]}>
      {back ? (
        <IconButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
          <BackIcon />
        </IconButton>
      ) : (
        <View style={{ width: 12 }} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text kind="screen" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {note && (
          <Text kind="small" color="#3f2417" style={{ fontSize: 14.5 }}>
            {note}
          </Text>
        )}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  main: {
    zIndex: 4,
    flexDirection: "row",
    alignItems: "flex-start",
    paddingLeft: 18,
    paddingRight: 14,
    paddingBottom: 6,
  },
  sub: {
    zIndex: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 4,
    paddingRight: 14,
    paddingBottom: 8,
  },
  iconButton: { width: 44, height: 44, marginTop: -4, alignItems: "center", justifyContent: "center" },
  dot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#fdf0d8",
    backgroundColor: colors.stroke,
  },
  stroke: { position: "absolute", top: -3, left: 0, width: 160, height: 18 },
});
