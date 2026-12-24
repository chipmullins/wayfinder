import { Pressable, StyleSheet, View } from "react-native";
import { dateTime } from "@shared/format";
import type { Announcement } from "@shared/types";
import { useMe } from "@/lib/api";
import { dismiss, useAnnouncements } from "@/lib/alerts";
import { colors } from "@/lib/theme";
import { CloseIcon } from "./icons";
import { Text } from "./Text";

export function Announcements() {
  const signedIn = Boolean(useMe().data?.user);
  return useAnnouncements().map((announcement) => (
    <Banner key={announcement.id} announcement={announcement} onClose={() => dismiss(announcement.id, signedIn)} />
  ));
}

export const Banner = ({
  announcement: { kind, title, body, happensAt },
  onClose,
}: {
  announcement: Pick<Announcement, "kind" | "title" | "body" | "happensAt">;
  onClose?(): void;
}) => (
  <View style={[styles.box, kind === "maintenance" && { backgroundColor: colors.red }]} accessibilityRole="alert">
    <View style={{ flex: 1 }}>
      <Text kind="strong" color={colors.ribbon}>
        {title}
      </Text>
      {happensAt && (
        <Text kind="label" color={colors.ribbon}>
          Starts {dateTime(happensAt)}, your time.
        </Text>
      )}
      {!!body && <Text color={colors.card}>{body}</Text>}
    </View>
    {onClose && (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Close ${title}`}
        hitSlop={10}
        onPress={onClose}
        style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
      >
        <CloseIcon size={20} color={colors.ribbon} />
      </Pressable>
    )}
  </View>
);

const styles = StyleSheet.create({
  box: { flexDirection: "row", gap: 8, padding: 14, paddingRight: 8, borderRadius: 8, backgroundColor: colors.plum },
});
