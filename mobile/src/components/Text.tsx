import { Text as NativeText, type TextProps, type TextStyle } from "react-native";
import { colors, fonts } from "@/lib/theme";

const kinds = {
  title: { fontFamily: fonts.title, fontSize: 30, lineHeight: 34, color: colors.dark },
  screen: { fontFamily: fonts.title, fontSize: 26, lineHeight: 30, color: colors.dark },
  heading: { fontFamily: fonts.title, fontSize: 21, lineHeight: 26, color: colors.red },
  total: { fontFamily: fonts.title, fontSize: 29, lineHeight: 34, color: colors.dark },
  figure: { fontFamily: fonts.title, fontSize: 23, lineHeight: 28, color: colors.dark },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  strong: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.5, color: colors.soft },
  label: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 19, color: colors.ink },
  link: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 19, color: colors.gold, textDecorationLine: "underline" },
} satisfies Record<string, TextStyle>;

export type TextKind = keyof typeof kinds;

/** The fonts draw old-style numbers by default, which look uneven in tables, so ask for the regular ones. */
export const Text = ({ kind = "body", color, style, ...props }: TextProps & { kind?: TextKind; color?: string }) => (
  <NativeText
    maxFontSizeMultiplier={1.35}
    {...props}
    style={[kinds[kind], { fontVariant: ["lining-nums"] }, color ? { color } : null, style]}
  />
);

/** For text inside another text, where only the look of a few words changes. */
export const Bold = ({ color, ...props }: TextProps & { color?: string }) => (
  <NativeText {...props} style={[{ fontFamily: fonts.bold }, color ? { color } : null, props.style]} />
);
