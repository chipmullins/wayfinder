import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { number } from "@shared/format";
import type { Item } from "@shared/types";
import { colors, rarityColor } from "@/lib/theme";
import { useOpenItem } from "./ItemSheet";
import { Text } from "./Text";
import { ItemIcon } from "./ui";

/** An item with a note under its name and a price on the right. Pressing it opens the item. */
export function TradeRow({
  item,
  count = 1,
  note,
  last,
  children,
  below,
}: {
  item: Item;
  count?: number;
  note: ReactNode;
  last?: boolean;
  children: ReactNode;
  /** Buttons, which can't sit inside the part that opens the item. */
  below?: ReactNode;
}) {
  const open = useOpenItem();
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0, paddingBottom: 0 }]}>
      <Pressable
        accessibilityRole="button"
        onPress={() => open(item)}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.55 }]}
      >
        <ItemIcon item={item} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text kind="strong" color={rarityColor(item.rarity)}>
            {count > 1 && `${number(count)} `}
            {item.name}
          </Text>
          <Text kind="small">{note}</Text>
        </View>
        <View style={{ alignItems: "flex-end", maxWidth: "42%" }}>{children}</View>
      </Pressable>
      {below}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  main: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 44 },
});
