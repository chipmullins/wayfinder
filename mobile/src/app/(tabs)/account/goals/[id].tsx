import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { number } from "@shared/format";
import type { GoalDetail, GoalItem, GoalOption, GoalStep } from "@shared/types";
import { useOpenItem } from "@/components/ItemSheet";
import { CheckIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import {
  Bar,
  Button,
  Card,
  Coins,
  Facts,
  Icon,
  Input,
  ItemIcon,
  Loaded,
  Muted,
  Notice,
  Pills,
  Row,
  Select,
  WikiLink,
  openWiki,
} from "@/components/ui";
import { api, reloadPlayer, usePlayerData, useSelected } from "@/lib/api";
import { colors, rarityColor } from "@/lib/theme";

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = usePlayerData<GoalDetail>(`/goals/${id}`);
  return (
    <Screen title={query.data?.item.name ?? "Goal"}>
      <Loaded query={query}>{(goal) => <Goal goal={goal} />}</Loaded>
    </Screen>
  );
}

function Goal({ goal }: { goal: GoalDetail }) {
  const { account } = useSelected();
  const [tab, setTab] = useState<"left" | "recipe">("left");
  const path = `/accounts/${account.id}/goals/${goal.id}`;
  const change = useMutation({ mutationFn: (body: object) => api(path, "PATCH", body), onSuccess: reloadPlayer });
  const remove = useMutation({
    mutationFn: () => api(path, "DELETE"),
    onSuccess: () => {
      router.back();
      void reloadPlayer();
    },
  });
  const askToRemove = () =>
    Alert.alert("Remove this goal?", "Your items stay where they are. You can add the goal again later.", [
      { text: "Keep it", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove.mutate() },
    ]);
  const items = new Map(goal.items.map((item) => [item.id, item]));
  const { coin, cost, buyInstead } = goal;
  const error = change.error ?? remove.error;
  return (
    <>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
          <ItemIcon item={goal.item} size={60} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text kind="strong">{goal.progress >= 1 ? "Ready to craft" : "Progress"}</Text>
            <Bar asPercent value={goal.progress} max={1} label={`${goal.item.name} progress`} />
          </View>
        </View>
        <Facts
          facts={[
            ["Cost to finish", <Coins key="cost" copper={cost} />],
            coin !== null &&
              cost > 0 && [
                coin >= cost ? "Left over" : "Still short",
                <Coins key="l" copper={Math.abs(coin - cost)} />,
              ],
            Boolean(buyInstead) && ["Buying it finished", <Coins key="buy" copper={buyInstead!} />],
          ]}
        />
        <Quantity key={goal.quantity} value={goal.quantity} onChange={(quantity) => change.mutate({ quantity })} />
        {error && <Notice tone="error">{error.message}</Notice>}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button style={{ flex: 1 }} onPress={() => openWiki(goal.item.name)}>
            Wiki
          </Button>
          <Button style={{ flex: 1 }} tone="danger" disabled={remove.isPending} onPress={askToRemove}>
            Remove goal
          </Button>
        </View>
      </Card>
      <Card tight>
        <Pills
          even
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            ["left", "Still to get"],
            ["recipe", "The whole recipe"],
          ]}
        />
      </Card>
      {tab === "left" ? (
        <StillToGet goal={goal} items={items} />
      ) : (
        <Card title="The whole recipe">
          <Muted>{change.isPending ? "Updating…" : "Prices are the lowest listings."}</Muted>
          <View>
            {goal.plan.parts.map((step) => (
              <StepRow
                key={`${step.kind}${step.id}`}
                step={step}
                items={items}
                depth={0}
                busy={change.isPending}
                onChoose={(itemId, key) => change.mutate({ choice: { itemId, key } })}
              />
            ))}
          </View>
        </Card>
      )}
    </>
  );
}

function Quantity({ value, onChange }: { value: number; onChange(quantity: number): void }) {
  const [text, setText] = useState(String(value));
  const save = () => {
    const quantity = Math.min(250, Math.max(1, Math.floor(Number(text)) || value));
    setText(String(quantity));
    if (quantity !== value) onChange(quantity);
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text>How many</Text>
      <Input
        accessibilityLabel="How many"
        keyboardType="number-pad"
        returnKeyType="done"
        maxLength={3}
        selectTextOnFocus
        value={text}
        onChangeText={(next) => setText(next.replace(/\D/g, ""))}
        onEndEditing={save}
        style={{ width: 80, textAlign: "center" }}
      />
    </View>
  );
}

function StillToGet({ goal, items }: { goal: GoalDetail; items: Map<number, GoalItem> }) {
  return (
    <>
      <Card title="Buy on the Trading Post">
        <Needs
          list={goal.shopping}
          items={items}
          empty="Nothing left to buy."
          right={({ count, each }) => (
            <Text>
              <Coins copper={count * each} />
            </Text>
          )}
        />
      </Card>
      <Card title="Spend at vendors">
        {goal.vendorCoin > 0 || goal.currencies.length > 0 ? (
          <View>
            {goal.vendorCoin > 0 && (
              <Row
                last={!goal.currencies.length}
                right={
                  <Text>
                    <Coins copper={goal.vendorCoin} />
                  </Text>
                }
              >
                Coin
              </Row>
            )}
            {goal.currencies.map(({ id, name, icon, need, have }, i) => (
              <Row
                key={id}
                last={i === goal.currencies.length - 1}
                left={<Icon src={icon} name={name} size={30} />}
                right={
                  <Text kind="strong" color={have >= need ? colors.green : undefined}>
                    {number(have)}/{number(need)}
                  </Text>
                }
              >
                {name}
              </Row>
            ))}
          </View>
        ) : (
          <Muted>No currencies needed.</Muted>
        )}
      </Card>
      <Card title="Earn by playing">
        <Needs
          list={goal.earn}
          items={items}
          empty="Nothing left to earn."
          right={({ id }) => <WikiLink title={items.get(id)!.name}>How</WikiLink>}
        />
      </Card>
    </>
  );
}

function Needs<T extends { id: number; count: number }>({
  list,
  items,
  empty,
  right,
}: {
  list: T[];
  items: Map<number, GoalItem>;
  empty: string;
  right(need: T): ReactNode;
}) {
  const open = useOpenItem();
  if (!list.length) return <Muted>{empty}</Muted>;
  return (
    <View>
      {list.map((need, i) => {
        const item = items.get(need.id)!;
        return (
          <Row
            key={need.id}
            last={i === list.length - 1}
            left={<ItemIcon item={item} size={32} />}
            onPress={() => open(item)}
            right={right(need)}
          >
            <Text kind="strong" color={rarityColor(item.rarity)}>
              {number(need.count)} {item.name}
            </Text>
          </Row>
        );
      })}
    </View>
  );
}

interface StepProps {
  step: GoalStep;
  items: Map<number, GoalItem>;
  depth: number;
  busy: boolean;
  onChoose(id: number, key: string): void;
}

function StepRow({ step, items, depth, busy, onChoose }: StepProps) {
  const [open, setOpen] = useState(depth === 0);
  const openItem = useOpenItem();
  const item = step.kind === "item" ? items.get(step.id)! : null;
  const name = item?.name ?? step.name ?? "";
  const done = !step.missing;
  const hasParts = step.parts.length > 0;
  return (
    <View>
      <View style={styles.step}>
        {hasParts ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`Parts of ${name}`}
            hitSlop={8}
            onPress={() => setOpen(!open)}
            style={styles.twist}
          >
            <Text kind="strong">{open ? "–" : "+"}</Text>
          </Pressable>
        ) : (
          <View style={{ width: 28, alignItems: "center" }}>
            {done && <CheckIcon color={colors.green} size={18} />}
          </View>
        )}
        <Pressable
          disabled={!item}
          accessibilityRole={item ? "button" : undefined}
          onPress={() => item && openItem(item)}
          style={({ pressed }) => [styles.need, (pressed || done) && { opacity: 0.65 }]}
        >
          {item ? <ItemIcon item={item} size={30} /> : <Icon src={step.icon} name={name} size={30} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text kind="strong" color={item ? rarityColor(item.rarity) : undefined} style={{ lineHeight: 19 }}>
              {name}
            </Text>
            {item && <Text kind="small">{describe(step, item)}</Text>}
          </View>
          <Text kind="label">
            {step.isCoin ? <Coins copper={step.need} /> : `${number(step.have)}/${number(step.need)}`}
          </Text>
        </Pressable>
      </View>
      {step.options && step.chosen && !done && (
        <Select
          label={`How to get ${name}`}
          value={step.chosen}
          disabled={busy}
          onChange={(key) => onChoose(step.id, key)}
          options={step.options.map((option) => [option.key, optionLabel(option)])}
          style={{ marginLeft: 36, marginBottom: 8 }}
        />
      )}
      {hasParts && open && (
        // The deepest parts stop moving in, or there would be no room left on a phone.
        <View style={depth < 3 && styles.parts}>
          {step.parts.map((part) => (
            <StepRow
              key={`${part.kind}${part.id}`}
              step={part}
              items={items}
              depth={depth + 1}
              busy={busy}
              onChoose={onChoose}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function describe(step: GoalStep, item: GoalItem): ReactNode {
  if (!step.missing)
    return step.have ? `In ${item.places.map(({ place }) => place).join(", ")}` : "Left over from another part";
  const times = step.times ?? 1;
  switch (step.method) {
    case "buy":
      return (
        <>
          Buy {number(step.missing)} for <Coins copper={step.missing * (step.each ?? 0)} />
        </>
      );
    case "craft": {
      const { disciplines = [], rating } = step;
      if (!disciplines.length) return `Craft ${number(times)}×`;
      const who = disciplines.length > 3 ? "any discipline" : disciplines.join(" or ");
      return `Craft ${number(times)}×, ${who}${rating ? ` ${rating}` : ""}`;
    }
    case "forge":
      return step.average
        ? `Mystic Forge, about ${number(times)} tries (${Math.round(step.average * 100)}% each on average)`
        : `Mystic Forge${times > 1 ? `, ${number(times)}×` : ""}`;
    case "vendor":
      return `Buy from a vendor${times > 1 ? `, ${number(times)}×` : ""}`;
    default:
      return "Earn it by playing";
  }
}

const NAMES = {
  buy: "Trading Post",
  craft: "Craft it",
  forge: "Mystic Forge",
  vendor: "Vendor",
  earn: "Earn it",
  have: "",
};

const inCoin = (copper: number) =>
  (
    [
      [Math.floor(copper / 10_000), "g"],
      [Math.floor(copper / 100) % 100, "s"],
      [copper % 100, "c"],
    ] as const
  )
    .filter(([amount]) => amount)
    .map(([amount, unit]) => `${number(amount)}${unit}`)
    .join(" ");

function optionLabel({ method, count, price }: GoalOption): string {
  if (!price) return NAMES[method];
  const cost = price
    .map((part) => (part.isCoin ? inCoin(part.count) : `${number(part.count)} ${part.name}`))
    .join(" + ");
  return `Vendor: ${count > 1 ? `${number(count)} for ` : ""}${cost}`;
}

const styles = StyleSheet.create({
  step: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 50 },
  twist: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: 6,
  },
  need: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 5 },
  parts: { marginLeft: 13, paddingLeft: 8, borderLeftWidth: 1, borderLeftColor: colors.edge },
});
