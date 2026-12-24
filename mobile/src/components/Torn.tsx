import { useState, type ReactNode } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import top from "@assets/torn-top.png";
import bottom from "@assets/torn-bottom.png";
import left from "@assets/torn-left.png";
import right from "@assets/torn-right.png";
import topLeft from "@assets/torn-tl.png";
import topRight from "@assets/torn-tr.png";
import bottomLeft from "@assets/torn-bl.png";
import bottomRight from "@assets/torn-br.png";
import { colors } from "@/lib/theme";

/** How thick the torn edge is, how far it reaches outside the paper, and how long one piece of it is. */
const EDGE = 16;
const OUT = 5;
const PIECE = 170;

const Corner = ({ source, style }: { source: ImageSourcePropType; style: ViewStyle }) => (
  <View style={[styles.corner, style]}>
    <Image source={source} style={styles.corner} />
  </View>
);

/** Repeats the piece as often as it fits, stretched a little so the ends line up with the corners. */
export function TornEdge({ side, length }: { side: "top" | "bottom" | "left" | "right"; length: number }) {
  const across = side === "top" || side === "bottom";
  const pieces = Math.max(1, Math.round(length / PIECE));
  const size = length / pieces;
  const source = { top, bottom, left, right }[side];
  return (
    <>
      {Array.from({ length: pieces }, (_, i) => (
        <Image
          key={i}
          source={source}
          resizeMode="stretch"
          style={
            across
              ? { position: "absolute", left: i * size, width: size, height: EDGE }
              : { position: "absolute", top: i * size, height: size, width: EDGE }
          }
        />
      ))}
    </>
  );
}

/** A sheet of paper with a torn, painted edge. */
export function Torn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const across = size.width + (OUT - EDGE) * 2;
  const down = size.height + (OUT - EDGE) * 2;
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        if (layout.width !== size.width || layout.height !== size.height) setSize(layout);
      }}
    >
      <View style={styles.paper} />
      {size.width > 0 && (
        <View style={styles.edges} pointerEvents="none" accessibilityElementsHidden>
          <View style={{ position: "absolute", top: 0, left: EDGE }}>
            <TornEdge side="top" length={across} />
          </View>
          <View style={{ position: "absolute", bottom: EDGE, left: EDGE }}>
            <TornEdge side="bottom" length={across} />
          </View>
          <View style={{ position: "absolute", left: 0, top: EDGE }}>
            <TornEdge side="left" length={down} />
          </View>
          <View style={{ position: "absolute", right: EDGE, top: EDGE }}>
            <TornEdge side="right" length={down} />
          </View>
          <Corner source={topLeft} style={{ top: 0, left: 0 }} />
          <Corner source={topRight} style={{ top: 0, right: 0 }} />
          <Corner source={bottomLeft} style={{ bottom: 0, left: 0 }} />
          <Corner source={bottomRight} style={{ bottom: 0, right: 0 }} />
        </View>
      )}
      <View style={[styles.content, style]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    position: "absolute",
    top: 7,
    left: 7,
    right: 7,
    bottom: 7,
    backgroundColor: colors.card,
    boxShadow: "0 12px 24px -4px rgba(82, 30, 14, 0.42)",
  },
  edges: { position: "absolute", top: -OUT, left: -OUT, right: -OUT, bottom: -OUT },
  corner: { position: "absolute", width: EDGE, height: EDGE },
  content: { padding: 18, paddingTop: 17 },
});
