import { useEffect, type ReactNode } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { closeSheet, useOverlay } from "@/lib/overlay";
import { colors } from "@/lib/theme";
import { CloseIcon } from "./icons";
import { Text } from "./Text";
import { TornEdge } from "./Torn";

/** Draws the open sheet and the short messages above every screen. */
export function OverlayHost() {
  const { sheet, message } = useOverlay();
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      {sheet && (
        <Sheet key={sheet.key} label={sheet.label}>
          {sheet.content}
        </Sheet>
      )}
      {message && (
        <Animated.View
          entering={FadeIn.duration(150)}
          exiting={FadeOut.duration(200)}
          style={[styles.toast, { bottom: bottom + 84 }]}
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <Text kind="strong" color={colors.ribbon} style={{ textAlign: "center" }}>
            {message}
          </Text>
        </Animated.View>
      )}
    </>
  );
}

/** How far or how fast to pull a sheet down before it closes. */
const PULL = { far: 110, fast: 900 };

function Sheet({ label, children }: { label: string; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const y = useSharedValue(0);

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      closeSheet();
      return true;
    });
    return () => back.remove();
  }, []);

  const pull = Gesture.Pan()
    .onUpdate((e) => {
      y.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > PULL.far || e.velocityY > PULL.fast) scheduleOnRN(closeSheet);
      else y.set(withSpring(0, { damping: 26, stiffness: 260 }));
    });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityLabel="Close" onPress={closeSheet} style={styles.scrim} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.bottom} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.duration(240)} exiting={SlideOutDown.duration(200)}>
          <Animated.View style={[styles.sheet, { maxHeight: height * 0.86 }, moved]} accessibilityLabel={label}>
            <View style={styles.edge} pointerEvents="none">
              <TornEdge side="top" length={width + 24} />
            </View>
            <GestureDetector gesture={pull}>
              <View style={styles.grip}>
                <View style={styles.handle} />
              </View>
            </GestureDetector>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: bottom + 24, gap: 13 }}
            >
              {children}
            </ScrollView>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={closeSheet} style={styles.close}>
              <CloseIcon />
            </Pressable>
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(50,20,10,0.5)" },
  bottom: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.card, boxShadow: "0 -8px 18px rgba(60, 20, 10, 0.4)" },
  edge: { position: "absolute", top: -6, left: -12, height: 16 },
  grip: { height: 26, alignItems: "center", justifyContent: "flex-end" },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line },
  close: {
    position: "absolute",
    top: 12,
    right: 8,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  toast: {
    position: "absolute",
    left: 20,
    right: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.dark,
  },
});
