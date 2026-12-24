import type { UseQueryResult } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import type { Item, Stack } from "@shared/types";
import { number, percent, wikiUrl } from "@shared/format";
import { asset } from "@/lib/api";
import { closeSheet, showSheet } from "@/lib/overlay";
import { colors, fonts, rarityColor } from "@/lib/theme";
import { CheckIcon, ChevronIcon, DownIcon, StarIcon, Tick } from "./icons";
import { Bold, Text } from "./Text";
import { Torn } from "./Torn";

export function Card({
  title,
  aside,
  children,
  tight,
  style,
}: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  /** For a card that only holds a row of controls. */
  tight?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Torn style={[{ gap: 10 }, tight && { padding: 8, paddingVertical: 8 }, style]}>
      {(title || aside) && (
        <View style={styles.head}>
          {title && (
            <Text kind="heading" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Text>
          )}
          {aside}
        </View>
      )}
      {children}
    </Torn>
  );
}

export const Muted = ({ children }: { children: ReactNode }) => (
  <Text kind="small" style={{ fontSize: 14.5, lineHeight: 20 }}>
    {children}
  </Text>
);

export const Notice = ({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "error" }) => (
  <View style={[styles.notice, tone === "error" && { backgroundColor: "#f6dcd3" }]} accessibilityRole="alert">
    <Text color={tone === "error" ? "#7a2115" : "#5d3e06"} style={{ fontSize: 15, lineHeight: 20 }}>
      {children}
    </Text>
  </View>
);

/** Explains why part of a screen is empty, with a link when a new key would fix it. */
export const Problem = ({ children }: { children: string | null | undefined }) =>
  children ? (
    <Card>
      <Notice>{children}</Notice>
      {children.includes("permission") && <Button onPress={() => router.push("/connect")}>Connect a new key</Button>}
    </Card>
  ) : null;

export const Loading = () => (
  <View style={{ padding: 40 }}>
    <ActivityIndicator color={colors.red} accessibilityLabel="Loading" />
  </View>
);

export function Failed({ error, retry }: { error: Error; retry(): void }) {
  return (
    <Card>
      <Notice tone="error">{error.message}</Notice>
      <Button onPress={retry}>Try again</Button>
    </Card>
  );
}

export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) return <Failed error={query.error} retry={() => void query.refetch()} />;
  return <Loading />;
}

export function Button({
  children,
  onPress,
  tone = "plain",
  disabled,
  style,
  label,
}: {
  children: string;
  onPress(): void;
  tone?: "plain" | "primary" | "danger";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tone === "primary" && { backgroundColor: colors.gold, borderColor: colors.gold },
        tone === "danger" && { borderColor: colors.red },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      <Text
        kind="strong"
        numberOfLines={1}
        color={tone === "primary" ? colors.card : tone === "danger" ? colors.red : colors.ink}
      >
        {children}
      </Text>
    </Pressable>
  );
}

export const Link = ({
  children,
  to,
  onPress,
  disabled,
  label,
}: {
  children: string;
  to?: Href;
  onPress?(): void;
  disabled?: boolean;
  label?: string;
}) => (
  <Pressable
    accessibilityRole={to ? "link" : "button"}
    accessibilityLabel={label}
    hitSlop={12}
    disabled={disabled}
    onPress={() => (to ? router.push(to) : onPress?.())}
    style={({ pressed }) => (pressed || disabled) && { opacity: 0.5 }}
  >
    <Text kind="link">{children}</Text>
  </Pressable>
);

export const openWeb = (url: string) =>
  void WebBrowser.openBrowserAsync(url, { toolbarColor: colors.card, controlsColor: colors.red });
export const openWiki = (title: string) => openWeb(wikiUrl(title));
export const WikiLink = ({ title, children = "Wiki" }: { title: string; children?: string }) => (
  <Link onPress={() => openWiki(title)} label={`${title} on the wiki`}>
    {children}
  </Link>
);

interface Choice<T> {
  options: [NoInfer<T>, string][];
  value: T;
  onChange(value: NoInfer<T>): void;
  label: string;
}
/** A few choices side by side. They scroll when they don't fit, or share the width with `even`. */
export function Pills<T extends string | number>({
  options,
  value,
  onChange,
  label,
  even,
}: Choice<T> & { even?: boolean }) {
  const pills = options.map(([key, text]) => {
    const on = key === value;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(key)}
        style={[styles.pill, even && { flex: 1, paddingHorizontal: 4 }, on && styles.on]}
      >
        <Text kind="label" numberOfLines={1} adjustsFontSizeToFit={even} color={on ? colors.card : colors.ink}>
          {text}
        </Text>
      </Pressable>
    );
  });
  return even ? (
    <View style={styles.pills} accessibilityLabel={label}>
      {pills}
    </View>
  ) : (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.pills}
      style={{ flexGrow: 0 }}
      accessibilityLabel={label}
    >
      {pills}
    </ScrollView>
  );
}

function Options<T extends string | number>({ options, value, onChange, label }: Choice<T>) {
  return (
    <>
      <Text kind="heading">{label}</Text>
      <View>
        {options.map(([key, text], i) => (
          <Row
            key={key}
            last={i === options.length - 1}
            selected={key === value}
            onPress={() => {
              closeSheet();
              onChange(key);
            }}
            right={key === value ? <CheckIcon color={colors.green} /> : <View />}
          >
            <Text kind={key === value ? "strong" : "body"}>{text}</Text>
          </Row>
        ))}
      </View>
    </>
  );
}
/** A longer list of choices, which opens in a sheet. */
export function Select<T extends string | number>({
  style,
  disabled,
  placeholder,
  ...choice
}: Choice<T> & { style?: StyleProp<ViewStyle>; disabled?: boolean; placeholder?: string }) {
  const chosen = choice.options.find(([key]) => key === choice.value)?.[1];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${choice.label}: ${chosen ?? placeholder ?? ""}`}
      disabled={disabled}
      onPress={() => showSheet(choice.label, <Options {...choice} />)}
      style={({ pressed }) => [styles.input, styles.select, (pressed || disabled) && { opacity: 0.6 }, style]}
    >
      <Text numberOfLines={1} style={{ flexShrink: 1 }}>
        {chosen ?? placeholder}
      </Text>
      <DownIcon />
    </Pressable>
  );
}

export const Input = ({ style, ...props }: TextInputProps) => (
  <TextInput
    placeholderTextColor="#746b5e"
    selectionColor={colors.red}
    maxFontSizeMultiplier={1.35}
    {...props}
    style={[styles.input, style]}
  />
);
export const SearchInput = ({ label, ...props }: TextInputProps & { label: string }) => (
  <Input
    accessibilityLabel={label}
    placeholder={label}
    autoCorrect={false}
    autoCapitalize="none"
    returnKeyType="search"
    clearButtonMode="while-editing"
    maxLength={80}
    {...props}
  />
);
export const Field = ({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) => (
  <View style={{ gap: 4 }}>
    <Text kind="strong">{label}</Text>
    <Input accessibilityLabel={label} accessibilityHint={hint} {...props} />
    {hint && <Text kind="small">{hint}</Text>}
  </View>
);

export function Bar({
  value,
  max,
  label,
  tone = "gold",
  asPercent,
}: {
  value: number;
  max: number;
  label: string;
  tone?: "gold" | "green" | "violet";
  asPercent?: boolean;
}) {
  // Rounds down, so nothing says 100% before it's done.
  const done = max > 0 ? Math.min(100, Math.floor((value / max) * 100)) : 0;
  return (
    <View
      style={styles.barRow}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max, now: value }}
    >
      <View style={styles.bar}>
        <View
          style={{
            width: `${percent(value, max)}%`,
            height: "100%",
            borderRadius: 4,
            backgroundColor: { gold: "#a87516", green: "#2e9e58", violet: "#7b4fd0" }[tone],
          }}
        />
      </View>
      <Text kind="small" style={{ minWidth: 44, textAlign: "right", fontVariant: ["lining-nums", "tabular-nums"] }}>
        {asPercent ? `${done}%` : `${number(value)}/${number(max)}`}
      </Text>
    </View>
  );
}

export const Tag = ({ children, bad }: { children: string; bad?: boolean }) => (
  <View style={[styles.tag, bad && { backgroundColor: "#f6dcd3" }]}>
    <Text kind="label" style={{ fontSize: 13.5, lineHeight: 18 }} color={bad ? "#7a2115" : "#4a4339"}>
      {children}
    </Text>
  </View>
);

/** One line of a list. It gets an arrow when it leads somewhere, unless something else is on the right. */
export function Row({
  children,
  left,
  right,
  onPress,
  last,
  selected,
  label,
}: {
  children: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?(): void;
  last?: boolean;
  selected?: boolean;
  label?: string;
}) {
  const content = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>{typeof children === "string" ? <Text>{children}</Text> : children}</View>
      {right ?? (onPress && <ChevronIcon />)}
    </>
  );
  const style = [styles.row, last && { borderBottomWidth: 0, paddingBottom: 0 }];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && { opacity: 0.55 }]}
    >
      {content}
    </Pressable>
  );
}

export function Switch({
  on,
  onChange,
  children,
  note,
  disabled,
}: {
  on: boolean;
  onChange(on: boolean): void;
  children: string;
  note?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={children}
      accessibilityHint={note}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onChange(!on);
      }}
      style={[styles.switchRow, disabled && { opacity: 0.6 }]}
    >
      <View style={{ flex: 1 }}>
        <Text kind={note ? "strong" : "body"}>{children}</Text>
        {note && <Text kind="small">{note}</Text>}
      </View>
      <View style={[styles.track, on && { backgroundColor: colors.green }]}>
        <View style={[styles.thumb, on && { transform: [{ translateX: 22 }] }]} />
      </View>
    </Pressable>
  );
}

export const CheckBox = ({
  on,
  onChange,
  children,
}: {
  on: boolean;
  onChange(on: boolean): void;
  children: string;
}) => (
  <Pressable
    accessibilityRole="checkbox"
    accessibilityState={{ checked: on }}
    onPress={() => onChange(!on)}
    style={{ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 40 }}
  >
    <Tick done={on} />
    <Text style={{ flexShrink: 1 }}>{children}</Text>
  </Pressable>
);

export const StarButton = ({ on, name, onToggle }: { on: boolean; name: string; onToggle(): void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Track ${name}`}
    accessibilityState={{ selected: on }}
    onPress={() => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      onToggle();
    }}
    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
  >
    <StarIcon filled={on} />
  </Pressable>
);

export function Icon({ src, name, size = 40 }: { src: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = { width: size, height: size, borderRadius: size > 30 ? 6 : 4 };
  if (src && failed !== src)
    return (
      <Image
        source={asset(src)}
        style={box}
        contentFit="contain"
        recyclingKey={src}
        accessible={false}
        onError={() => setFailed(src)}
      />
    );
  return (
    <View style={[box, { backgroundColor: "#ebe0cb", alignItems: "center", justifyContent: "center" }]}>
      <Text kind="heading" style={{ fontSize: size * 0.45, lineHeight: size * 0.6 }} maxFontSizeMultiplier={1}>
        {name.charAt(0)}
      </Text>
    </View>
  );
}

/** Professions have pale icons, which need something dark behind them. */
export const Portrait = ({ src, name, size = 44 }: { src: string | null; name: string; size?: number }) => (
  <View style={{ borderRadius: 7, overflow: "hidden", backgroundColor: "#3a1620" }}>
    <Icon src={src} name={name} size={size} />
  </View>
);

export const ItemIcon = ({ item, size = 40 }: { item: Item; size?: number }) => (
  <View style={{ borderWidth: 2, borderColor: rarityColor(item.rarity), borderRadius: 8, overflow: "hidden" }}>
    <Icon src={item.icon} name={item.name} size={size} />
  </View>
);

/** Item slots, six to a row like the smaller bags in the game. */
export function Slots({
  slots,
  onSelect,
  dimmed,
}: {
  slots: (Stack | null)[];
  onSelect(item: Stack): void;
  dimmed?: (item: Stack) => boolean;
}) {
  return (
    <View style={styles.slots}>
      {slots.map((slot, i) => (
        <View key={i} style={styles.cell}>
          {slot ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${slot.name}, ${number(slot.count)}`}
              onPress={() => onSelect(slot)}
              style={[
                styles.slot,
                { borderColor: rarityColor(slot.rarity) },
                (dimmed?.(slot) || !slot.count) && { opacity: 0.25 },
              ]}
            >
              {slot.icon ? (
                <Image source={asset(slot.icon)} style={StyleSheet.absoluteFill} recyclingKey={slot.icon} />
              ) : (
                <Text kind="heading" style={{ textAlign: "center" }}>
                  {slot.name.charAt(0)}
                </Text>
              )}
              {slot.count !== 1 && (
                <View style={styles.count}>
                  <Bold style={{ fontSize: 12.5, color: colors.dark }} maxFontSizeMultiplier={1.1}>
                    {number(slot.count)}
                  </Bold>
                </View>
              )}
            </Pressable>
          ) : (
            <View style={[styles.slot, styles.vacant]} />
          )}
        </View>
      ))}
    </View>
  );
}

const METALS = [
  ["g", "#8f6500"],
  ["s", "#63676b"],
  ["c", "#9a4f22"],
] as const;
/** Goes inside a Text, and takes its size and color from it. */
export function Coins({ copper }: { copper: number }) {
  const amounts = [Math.floor(copper / 10_000), Math.floor(copper / 100) % 100, copper % 100];
  const first = amounts.findIndex((amount) => amount > 0);
  const from = first < 0 ? 2 : first;
  return (
    <>
      {amounts.slice(from).map((amount, i) => {
        const [unit, color] = METALS[i + from]!;
        return (
          <Bold key={unit}>
            {i > 0 && "\u00a0"}
            {number(amount)}
            <Bold color={color}>{unit}</Bold>
          </Bold>
        );
      })}
    </>
  );
}

/** Small boxes with a label and a value, two to a row. */
export const Facts = ({ facts }: { facts: ([label: string, value: ReactNode] | false | null | undefined)[] }) => (
  <View style={styles.facts}>
    {facts.map(
      (fact) =>
        fact && (
          <View key={fact[0]} style={styles.fact}>
            <Text kind="small">{fact[0]}</Text>
            <Text kind="strong">{fact[1]}</Text>
          </View>
        ),
    )}
  </View>
);

/** Bigger numbers under a small label, three to a row. */
export const Stats = ({ stats }: { stats: ([label: string, value: ReactNode] | false | null | undefined)[] }) => (
  <View style={styles.stats}>
    {stats.map(
      (stat) =>
        stat && (
          <View key={stat[0]} style={{ minWidth: "28%" }}>
            <Text kind="small">{stat[0]}</Text>
            <Text kind="figure">{stat[1]}</Text>
          </View>
        ),
    )}
  </View>
);

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  notice: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 8, backgroundColor: "#f7e7c4" },
  button: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: 8,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  pills: { flexDirection: "row", gap: 6 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: 8,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  on: { backgroundColor: colors.plum, borderColor: colors.plum },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: 8,
    backgroundColor: "#fff",
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  select: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: "hidden" },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: "#ebe0cb",
    alignSelf: "flex-start",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    minHeight: 54,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3, backgroundColor: "#b9a88b" },
  thumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.card },
  slots: { flexDirection: "row", flexWrap: "wrap", margin: -3 },
  cell: { width: `${100 / 6}%`, aspectRatio: 1, padding: 3 },
  slot: { flex: 1, borderWidth: 2, borderRadius: 7, backgroundColor: "#f1e8d6", overflow: "hidden" },
  vacant: { borderWidth: 1, borderColor: colors.line, backgroundColor: "rgba(241,232,214,0.55)" },
  count: {
    position: "absolute",
    right: 1,
    bottom: 1,
    paddingHorizontal: 3,
    borderRadius: 4,
    backgroundColor: "rgba(255,252,245,0.93)",
  },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  fact: {
    flexGrow: 1,
    flexBasis: "46%",
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.well,
  },
  stats: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, columnGap: 12 },
});
