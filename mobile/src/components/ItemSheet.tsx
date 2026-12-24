import { useMutation } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { number } from "@shared/format";
import type { Ability, Gear, Item, ItemDetail, ItemDetails, Price, PriceWatch, Stack } from "@shared/types";
import { SelectedAccount, usePlayerData, useSelected } from "@/lib/api";
import { closeSheet, showSheet, toast } from "@/lib/overlay";
import { getPrefs } from "@/lib/prefs";
import { setTopic } from "@/lib/push";
import { colors, rarityColor } from "@/lib/theme";
import { reloadWatches, saveWatch, useRemoveWatch, useWatches, waitingFor } from "@/lib/watches";
import { Bold, Text } from "./Text";
import { Button, Coins, Facts, Icon, Input, ItemIcon, Link, Loaded, Notice, Pills, Row, openWiki } from "./ui";

/** Shows what an item does, what it's worth and where it's kept. Sheets open outside the screen, so they're told whose items to look at. */
export function useOpenItem() {
  const selected = useSelected();
  return (item: Item | Stack) =>
    showSheet(
      item.name,
      <SelectedAccount value={selected}>
        <ItemSheet item={item} />
      </SelectedAccount>,
    );
}

const describe = (item: Item) =>
  `${item.rarity} ${item.type.toLowerCase()}${item.level > 0 ? `, level ${item.level}` : ""}`;

const Head = ({ item, name = item.name }: { item: Item; name?: string }) => (
  <View style={styles.head}>
    <ItemIcon item={item} size={56} />
    <View style={{ flex: 1 }}>
      <Text kind="heading" color={rarityColor(item.rarity)} style={{ fontSize: 22 }}>
        {name}
      </Text>
      <Text kind="small">{describe(item)}</Text>
    </View>
  </View>
);

/** The numbers and effects the game shows for an item. */
function Details({ details, worn }: { details: ItemDetails; worn?: number }) {
  const { attributes, effects, bonuses } = details;
  return (
    <>
      {attributes.length > 0 && (
        <View>
          {attributes.map(({ name, value }) => (
            <View key={name} style={styles.pair}>
              <Text kind="small" color={colors.ink}>
                {name}
              </Text>
              <Text kind="label">{value}</Text>
            </View>
          ))}
        </View>
      )}
      {effects.map((line, i) => (
        <Text key={i} kind="small" color={colors.ink}>
          {line}
        </Text>
      ))}
      {bonuses.map((bonus, i) => (
        <Text key={i} kind="small" color={worn && i >= worn ? "#9c8c7a" : colors.ink}>
          {i + 1}. {bonus}
        </Text>
      ))}
    </>
  );
}

const Notes = ({ lines }: { lines: string[] }) => lines.length > 0 && <Text kind="small">{lines.join(". ")}</Text>;

function ItemSheet({ item }: { item: Item | Stack }) {
  const query = usePlayerData<ItemDetail>(`/items/${item.id}`);
  const price = (value: number | null) => (value ? <Coins copper={value} /> : "None");
  const count = "count" in item ? item.count : 0;
  const charges = "count" in item ? item.charges : 0;
  return (
    <>
      <Head item={item} />
      <Details details={item.details} />
      {!!item.description && <Text>{item.description}</Text>}
      {count > 1 && (
        <Text kind="small">
          {number(count)} in this stack{charges ? `, ${number(charges)} charges` : ""}
        </Text>
      )}
      <Notes lines={item.details.notes} />
      <Loaded query={query}>
        {({ total, places, price: tradingPost, vendorValue }) => (
          <>
            <Facts
              facts={[
                ["You have", number(total)],
                vendorValue ? ["Vendor pays", <Coins key="v" copper={vendorValue} />] : null,
                ...(tradingPost
                  ? ([
                      ["Highest buy offer", price(tradingPost.buy)],
                      ["Lowest listing", price(tradingPost.sell)],
                    ] as [string, ReactNode][])
                  : ([["Trading Post", "Not sold there"]] as [string, ReactNode][])),
              ]}
            />
            {places.length > 0 && (
              <View>
                {places.map(({ place, count }, i) => (
                  <Row key={place} last={i === places.length - 1} right={<Text kind="strong">{number(count)}</Text>}>
                    {place}
                  </Row>
                ))}
              </View>
            )}
            {tradingPost && <PriceWatches itemId={item.id} price={tradingPost} />}
          </>
        )}
      </Loaded>
      <Button onPress={() => openWiki(item.name)}>Open on the wiki</Button>
    </>
  );
}

const METALS = ["gold", "silver", "copper"] as const;

/** Shows what's being watched for one item, with a form to add a price. */
function PriceWatches({ itemId, price }: { itemId: number; price: Price }) {
  const mine = useWatches().data?.filter((watch) => watch.item.id === itemId) ?? [];
  const remove = useRemoveWatch();
  const [open, setOpen] = useState(false);
  return (
    <>
      {mine.map((watch) => (
        <View key={watch.id} style={styles.watching}>
          <Text style={{ flex: 1 }}>
            {watch.reachedAt ? "Reached: " : "Watching "}
            {!watch.reachedAt && waitingFor(watch.side).toLowerCase()}
            <Coins copper={watch.price} />
          </Text>
          <Link onPress={() => remove.mutate(watch.id)} disabled={remove.isPending}>
            Remove
          </Link>
        </View>
      ))}
      {open ? (
        <WatchForm itemId={itemId} price={price} onDone={() => setOpen(false)} />
      ) : (
        <Button onPress={() => setOpen(true)}>Watch the price</Button>
      )}
    </>
  );
}

function split(copper: number) {
  const parts = { gold: Math.floor(copper / 10_000), silver: Math.floor(copper / 100) % 100, copper: copper % 100 };
  return { gold: String(parts.gold), silver: String(parts.silver), copper: String(parts.copper) };
}

function WatchForm({ itemId, price, onDone }: { itemId: number; price: Price; onDone(): void }) {
  const startingAt = (side: PriceWatch["side"]) => split((side === "buy" ? price.sell : price.buy) ?? 0);
  const [side, setSide] = useState<PriceWatch["side"]>("buy");
  const [amount, setAmount] = useState(() => startingAt("buy"));
  const save = useMutation({
    mutationFn: saveWatch,
    onSuccess: async () => {
      onDone();
      toast("Watching the price.");
      await reloadWatches();
      const { alerts, topics } = getPrefs();
      if (!alerts || !topics.includes("prices")) await setTopic("prices", true);
    },
  });
  const part = (name: keyof typeof amount) => Math.floor(Number(amount[name])) || 0;
  return (
    <View style={styles.form}>
      <Text kind="strong">Tell me when</Text>
      <Pills
        even
        label="Tell me when"
        value={side}
        onChange={(next) => {
          setSide(next);
          setAmount(startingAt(next));
        }}
        options={[
          ["buy", "I can buy it for"],
          ["sell", "I can sell it for"],
        ]}
      />
      <View style={{ flexDirection: "row", gap: 9 }}>
        {METALS.map((metal) => (
          <View key={metal} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Input
              style={{ flex: 1, minWidth: 0 }}
              keyboardType="number-pad"
              maxLength={metal === "gold" ? 6 : 2}
              accessibilityLabel={metal}
              selectTextOnFocus
              value={amount[metal]}
              onChangeText={(text) => setAmount({ ...amount, [metal]: text.replace(/\D/g, "") })}
            />
            <Bold>{metal.charAt(0)}</Bold>
          </View>
        ))}
      </View>
      <Text kind="small">
        {side === "buy" ? "For when the lowest listing drops this far." : "For when the highest offer gets this high."}
      </Text>
      {save.isError && <Notice tone="error">{save.error.message}</Notice>}
      <Button
        tone="primary"
        disabled={save.isPending}
        onPress={() =>
          save.mutate({ itemId, side, price: part("gold") * 10_000 + part("silver") * 100 + part("copper") })
        }
      >
        Watch
      </Button>
    </View>
  );
}

/** Gear with a chosen stat set is known by it, as in "Berserker's Perfected Envoy Cowl". */
export const gearName = ({ name, stats }: Gear) => (stats && !name.startsWith(stats) ? `${stats} ${name}` : name);

export const openGear = (item: Gear) =>
  showSheet(
    item.name,
    <>
      <Head item={item} name={gearName(item)} />
      <Details details={item.details} />
      {item.upgrades.map((upgrade, i) => (
        <View key={i} style={styles.upgrade}>
          <ItemIcon item={upgrade} size={28} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text kind="strong" color={rarityColor(upgrade.rarity)}>
              {upgrade.name}
              {upgrade.details.bonuses.length > 0
                ? ` (${Math.min(upgrade.worn, 6)}/6)`
                : upgrade.count > 1 && ` ×${upgrade.count}`}
            </Text>
            <Details details={upgrade.details} worn={upgrade.worn} />
          </View>
        </View>
      ))}
      {!!item.description && <Text>{item.description}</Text>}
      <Notes lines={item.details.notes} />
      <Button onPress={() => openWiki(item.name)}>Open on the wiki</Button>
    </>,
  );

export const openAbility = (ability: Ability) =>
  showSheet(
    ability.name,
    <>
      <View style={styles.head}>
        <Icon src={ability.icon} name={ability.name} size={52} />
        <View style={{ flex: 1 }}>
          <Text kind="heading">{ability.name}</Text>
          <Text kind="small">{ability.kind}</Text>
        </View>
      </View>
      {!!ability.description && <Text>{ability.description}</Text>}
      {ability.facts.map((fact, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
          <Icon src={fact.icon} name={fact.text} size={26} />
          <View style={{ flex: 1 }}>
            <Text>
              {fact.text}
              {fact.value && (
                <>
                  : <Bold>{fact.value}</Bold>
                </>
              )}
            </Text>
            {fact.note && <Text kind="small">{fact.note}</Text>}
          </View>
        </View>
      ))}
      {ability.facts.some((fact) => fact.value?.includes(" / ")) && (
        <Text kind="small">Two values usually mean it differs between PvE, PvP and WvW.</Text>
      )}
      <Button
        onPress={() => {
          closeSheet();
          openWiki(ability.name);
        }}
      >
        Open on the wiki
      </Button>
    </>,
  );

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 13, paddingRight: 36 },
  pair: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 1 },
  watching: { flexDirection: "row", alignItems: "center", gap: 10 },
  form: { gap: 12, padding: 12, borderRadius: 8, backgroundColor: colors.well },
  upgrade: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
