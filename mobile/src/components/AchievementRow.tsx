import { useState } from "react";
import { View } from "react-native";
import type { Achievement } from "@shared/types";
import { api, reloadPlayer } from "@/lib/api";
import { toast } from "@/lib/overlay";
import { colors } from "@/lib/theme";
import { Tick } from "./icons";
import { Text } from "./Text";
import { Bar, Icon, Link, StarButton, WikiLink } from "./ui";

const STATUS = { done: "Done", progress: "In progress", todo: "Not started", locked: "Locked" };

export function AchievementRow({ achievement: a, last }: { achievement: Achievement; last?: boolean }) {
  const [open, setOpen] = useState(false);
  // Shows the star right away. The reload that follows brings the saved one.
  const [starred, setStarred] = useState<boolean | null>(null);
  const tracked = starred ?? a.tracked;
  const left = a.steps.filter((step) => !step.done).length;
  const toggle = async () => {
    setStarred(!tracked);
    try {
      await api(`/achievements/${a.id}/tracked`, "PUT", { tracked: !tracked });
      await reloadPlayer();
    } catch (err) {
      toast((err as Error).message);
    }
    setStarred(null);
  };
  return (
    <View
      style={[
        { flexDirection: "row", gap: 11, paddingVertical: 11 },
        !last && { borderBottomWidth: 1, borderBottomColor: colors.line },
      ]}
    >
      <Icon src={a.icon} name={a.name} size={42} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text kind="strong">{a.name}</Text>
        {!!(a.requirement || a.description) && <Text kind="small">{a.requirement || a.description}</Text>}
        {a.status !== "locked" && a.max > 1 && (
          <Bar value={a.current} max={a.max} label={a.name} tone={a.status === "done" ? "green" : "gold"} />
        )}
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14, minHeight: 26 }}>
          <Text kind="small" color={a.status === "done" ? colors.green : undefined}>
            {STATUS[a.status]}, {a.earned}/{a.points} points
          </Text>
          <WikiLink title={a.name} />
          {a.steps.length > 0 && (
            <Link onPress={() => setOpen(!open)}>
              {open ? "Hide steps" : left ? `${left} ${left === 1 ? "step" : "steps"} left` : "All steps done"}
            </Link>
          )}
        </View>
        {open &&
          a.steps.map((step, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8, paddingVertical: 2 }}>
              <Tick done={step.done} size={18} />
              <Text kind="small" color={step.done ? undefined : colors.ink} style={{ flex: 1 }}>
                {step.text}
              </Text>
            </View>
          ))}
      </View>
      <View style={{ marginRight: -8, marginTop: -8 }}>
        <StarButton on={tracked} name={a.name} onToggle={() => void toggle()} />
      </View>
    </View>
  );
}
