import { router } from "expo-router";
import { View } from "react-native";
import type { CharacterSummary } from "@shared/types";
import { AlertSwitch } from "@/components/AlertSwitch";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Card, Loaded, Muted, Portrait, Problem, Row, WikiLink } from "@/components/ui";
import { usePlayerData } from "@/lib/api";
import { birthdayDate, byBirthday, daysUntil, ordinal } from "@/lib/birthdays";
import { useNow } from "@/lib/ticker";

export default function Birthdays() {
  const query = usePlayerData<{ problem: string | null; characters: CharacterSummary[] }>("/characters");
  const now = useNow(60_000);
  return (
    <Screen title="Birthdays" note="Every character gets a gift each year.">
      <Loaded query={query}>
        {({ problem, characters }) => {
          const waiting = characters.filter((c) => c.birthday.waitingSince);
          return (
            <>
              <Problem>{problem}</Problem>
              {waiting.length > 0 && (
                <Card title="Gifts waiting">
                  <View>
                    {waiting.map((c, i) => (
                      <Row key={c.name} last={i === waiting.length - 1} left={<Portrait src={c.icon} name={c.name} />}>
                        <Text kind="strong">{c.name}</Text>
                        <Text kind="small">
                          {ordinal(c.birthday.turns - 1)} birthday was {birthdayDate(c.birthday.waitingSince!)}. Log in
                          as this character to get the gift.
                        </Text>
                      </Row>
                    ))}
                  </View>
                </Card>
              )}
              <Card title="Coming up">
                {characters.length ? (
                  <View>
                    {byBirthday(characters).map(({ name, icon, birthday }, i) => (
                      <Row
                        key={name}
                        last={i === characters.length - 1}
                        left={<Portrait src={icon} name={name} />}
                        onPress={() => router.push({ pathname: "/account/characters/[name]", params: { name } })}
                        right={
                          <View style={{ alignItems: "flex-end" }}>
                            <Text kind="strong">{daysUntil(birthday.at, now)}</Text>
                            <Text kind="small">{birthdayDate(birthday.at)}</Text>
                          </View>
                        }
                      >
                        <Text kind="strong">{name}</Text>
                        <Text kind="small">
                          {ordinal(birthday.turns)} birthday. {birthday.gift.contents.join(", ")}
                        </Text>
                      </Row>
                    ))}
                  </View>
                ) : (
                  <Muted>No characters to show.</Muted>
                )}
                <Muted>The first gift of each year also gives your account a one-time reward.</Muted>
                <WikiLink title="Birthday Gift">See them on the wiki</WikiLink>
              </Card>
              <Card>
                <AlertSwitch topic="birthdays" note="So the gift doesn't sit in the mail">
                  Remind me on the day
                </AlertSwitch>
              </Card>
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
