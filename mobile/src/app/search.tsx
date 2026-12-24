import { useEffect, useState } from "react";
import { View } from "react-native";
import { number } from "@shared/format";
import type { Item, Place } from "@shared/types";
import { useOpenItem } from "@/components/ItemSheet";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Icon, ItemIcon, Loaded, Muted, Row, SearchInput, openWiki } from "@/components/ui";
import { usePlayerData } from "@/lib/api";
import { rarityColor } from "@/lib/theme";

interface Results {
  items: (Item & { places: Place[] })[];
  achievements: { id: number; name: string; icon: string | null }[];
}

export default function Search() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  // Waits for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <Screen title="Search">
      <Card tight>
        <SearchInput
          autoFocus
          label="Items and achievements"
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => setQuery(text.trim())}
        />
      </Card>
      {query.length < 2 ? (
        <Card>
          <Muted>Type at least 2 letters to find where your items are, or an achievement.</Muted>
        </Card>
      ) : (
        <>
          <ResultList query={query} />
          <Button onPress={() => openWiki(query)}>Search the wiki instead</Button>
        </>
      )}
    </Screen>
  );
}

function ResultList({ query }: { query: string }) {
  const results = usePlayerData<Results>(`/search?q=${encodeURIComponent(query)}`);
  const open = useOpenItem();
  return (
    <Loaded query={results}>
      {({ items, achievements }) => (
        <>
          <Card title="Your items">
            {items.length ? (
              <View>
                {items.map((item, i) => (
                  <Row
                    key={item.id}
                    last={i === items.length - 1}
                    left={<ItemIcon item={item} size={38} />}
                    onPress={() => open(item)}
                  >
                    <Text kind="strong" color={rarityColor(item.rarity)}>
                      {item.name}
                    </Text>
                    <Text kind="small">{item.places.map((p) => `${p.place} (${number(p.count)})`).join(", ")}</Text>
                  </Row>
                ))}
              </View>
            ) : (
              <Muted>You don't have anything by that name.</Muted>
            )}
          </Card>
          <Card title="Achievements">
            {achievements.length ? (
              <View>
                {achievements.map((a, i) => (
                  <Row
                    key={a.id}
                    last={i === achievements.length - 1}
                    left={<Icon src={a.icon} name={a.name} size={38} />}
                    onPress={() => openWiki(a.name)}
                  >
                    {a.name}
                  </Row>
                ))}
              </View>
            ) : (
              <Muted>No achievements by that name.</Muted>
            )}
          </Card>
        </>
      )}
    </Loaded>
  );
}
