import { router } from "expo-router";
import { View } from "react-native";
import { hours } from "@shared/format";
import type { CharacterSummary } from "@shared/types";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Loaded, Muted, Portrait, Problem, Row } from "@/components/ui";
import { usePlayerData } from "@/lib/api";
import { daysUntil } from "@/lib/birthdays";
import { useNow } from "@/lib/ticker";

export default function Characters() {
  const query = usePlayerData<{ problem: string | null; characters: CharacterSummary[] }>("/characters");
  const now = useNow(60_000);
  return (
    <Screen title="Characters">
      <Loaded query={query}>
        {({ problem, characters }) => (
          <>
            <Problem>{problem}</Problem>
            {characters.length > 0 ? (
              <Card>
                <View>
                  {characters.map((c, i) => (
                    <Row
                      key={c.name}
                      last={i === characters.length - 1}
                      left={<Portrait src={c.icon} name={c.name} size={46} />}
                      onPress={() => router.push({ pathname: "/account/characters/[name]", params: { name: c.name } })}
                    >
                      <Text kind="strong">{c.name}</Text>
                      <Text kind="small">
                        Level {c.level} {c.race} {c.specialization ?? c.profession}
                      </Text>
                      <Text kind="small">
                        {hours(c.age)} played. Birthday {daysUntil(c.birthday.at, now).toLowerCase()}
                      </Text>
                    </Row>
                  ))}
                </View>
              </Card>
            ) : (
              !problem && (
                <Card>
                  <Muted>This account has no characters yet.</Muted>
                </Card>
              )
            )}
            <Button onPress={() => router.push("/account/birthdays")}>See upcoming birthdays</Button>
          </>
        )}
      </Loaded>
    </Screen>
  );
}
