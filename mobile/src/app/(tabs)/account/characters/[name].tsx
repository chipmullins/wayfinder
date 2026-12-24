import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { date, hours, number } from "@shared/format";
import type { Ability, CharacterDetail } from "@shared/types";
import { gearName, openAbility, openGear, useOpenItem } from "@/components/ItemSheet";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Card, Facts, Icon, ItemIcon, Loaded, Muted, Pills, Portrait, Row, Slots, Tag } from "@/components/ui";
import { usePlayerData } from "@/lib/api";
import { birthdayDate, ordinal } from "@/lib/birthdays";
import { colors, rarityColor } from "@/lib/theme";

type Part = "gear" | "build" | "bags" | "about";

export default function Character() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const query = usePlayerData<{ character: CharacterDetail }>(`/characters/${encodeURIComponent(name)}`);
  const [view, setView] = useState<Part>("gear");
  const c = query.data?.character;
  return (
    <Screen
      title={name}
      note={c && `Level ${c.level} ${c.race} ${c.profession}${c.specialization ? `, ${c.specialization}` : ""}`}
    >
      <Card tight>
        <Pills
          even
          label="Show"
          value={view}
          onChange={setView}
          options={[
            ["gear", "Gear"],
            ["build", "Build"],
            ["bags", "Bags"],
            ["about", "About"],
          ]}
        />
      </Card>
      <Loaded query={query}>
        {({ character }) => (
          <>
            {view === "gear" && <Equipment tabs={character.equipment} />}
            {view === "build" && <Builds builds={character.builds} />}
            {view === "bags" && <Bags bags={character.bags} />}
            {view === "about" && <About character={character} />}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Equipment({ tabs }: { tabs: CharacterDetail["equipment"] }) {
  const [tab, setTab] = useState(() => tabs.find((t) => t.active)?.tab ?? tabs[0]?.tab ?? 1);
  const items = tabs.find((t) => t.tab === tab)?.items ?? [];
  return (
    <Card title="Equipment">
      {tabs.length > 1 && (
        <Pills
          label="Equipment template"
          value={tab}
          onChange={setTab}
          options={tabs.map((t) => [t.tab, t.name || `Template ${t.tab}`])}
        />
      )}
      {items.length ? (
        <View>
          {items.map((item, i) => (
            <Row
              key={i}
              last={i === items.length - 1}
              left={<ItemIcon item={item} size={40} />}
              onPress={() => openGear(item)}
            >
              <Text kind="small">{item.slot}</Text>
              <Text kind="strong" color={rarityColor(item.rarity)}>
                {gearName(item)}
              </Text>
              {item.upgrades.length > 0 && (
                <Text kind="small">
                  {item.upgrades.map((u) => (u.count > 1 ? `${u.name} ×${u.count}` : u.name)).join(", ")}
                </Text>
              )}
            </Row>
          ))}
        </View>
      ) : (
        <Muted>Nothing equipped here. This needs a key with the builds permission.</Muted>
      )}
    </Card>
  );
}

const AbilityIcon = ({ ability, size }: { ability: Ability | null; size: number }) =>
  ability ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ability.name}
      onPress={() => openAbility(ability)}
      hitSlop={4}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      <Icon src={ability.icon} name={ability.name} size={size} />
    </Pressable>
  ) : (
    <View style={{ width: size, height: size, borderRadius: 6, backgroundColor: colors.line }} />
  );

function Builds({ builds }: { builds: CharacterDetail["builds"] }) {
  const [tab, setTab] = useState(() => builds.find((b) => b.active)?.tab ?? builds[0]?.tab ?? 1);
  const build = builds.find((b) => b.tab === tab);
  if (!build)
    return (
      <Card title="Build">
        <Muted>No build to show. This needs a key with the builds permission.</Muted>
      </Card>
    );
  return (
    <Card title="Build">
      {builds.length > 1 && (
        <Pills
          label="Build template"
          value={tab}
          onChange={setTab}
          options={builds.map((b) => [b.tab, b.name || `Build ${b.tab}`])}
        />
      )}
      <Text kind="strong">Skills</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {build.skills.map((skill, i) => (
          <AbilityIcon key={i} ability={skill} size={48} />
        ))}
      </View>
      {build.specializations.map((spec) => (
        <View
          key={spec.name}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: colors.line,
          }}
        >
          <Icon src={spec.icon} name={spec.name} size={42} />
          <Text kind="strong" style={{ flex: 1 }}>
            {spec.name}
          </Text>
          {spec.traits.map((trait, i) => (
            <AbilityIcon key={i} ability={trait} size={38} />
          ))}
        </View>
      ))}
    </Card>
  );
}

function Bags({ bags }: { bags: CharacterDetail["bags"] }) {
  const open = useOpenItem();
  if (!bags.length)
    return (
      <Card title="Bags">
        <Muted>No bags to show. This needs a key with the inventories permission.</Muted>
      </Card>
    );
  const total = bags.reduce((sum, bag) => sum + bag.size, 0);
  const used = bags.reduce((sum, bag) => sum + bag.slots.filter(Boolean).length, 0);
  return (
    <Card title="Bags" aside={<Muted>{`${used} of ${total} used`}</Muted>}>
      {bags.map((bag, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Text kind="strong">{bag.name}</Text>
          <Slots slots={bag.slots} onSelect={open} />
        </View>
      ))}
    </Card>
  );
}

const About = ({ character: c }: { character: CharacterDetail }) => (
  <Card>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
      <Portrait src={c.icon} name={c.name} size={64} />
      <View style={{ flex: 1 }}>
        <Text kind="heading">{c.name}</Text>
        <Text kind="small">{c.guild ? `Representing ${c.guild}` : "Not representing a guild"}</Text>
      </View>
    </View>
    <Facts
      facts={[
        ["Played", hours(c.age)],
        ["Deaths", number(c.deaths)],
        ["Created", date(c.created)],
        [`${ordinal(c.birthday.turns)} birthday`, birthdayDate(c.birthday.at)],
      ]}
    />
    {c.crafting.length > 0 && (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
        {c.crafting.map((craft) => (
          <Tag key={craft.discipline}>{`${craft.discipline} ${craft.rating}${craft.active ? "" : " (inactive)"}`}</Tag>
        ))}
      </View>
    )}
  </Card>
);
