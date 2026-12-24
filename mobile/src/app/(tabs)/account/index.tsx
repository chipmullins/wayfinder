import { router, type Href } from "expo-router";
import { View } from "react-native";
import { hours, number } from "@shared/format";
import type { GoalSummary, Overview } from "@shared/types";
import {
  CakeIcon,
  ChartIcon,
  ChestIcon,
  CoinIcon,
  GoalIcon,
  PeopleIcon,
  TradeIcon,
  TrophyIcon,
} from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Card, Loaded, Problem, Row, Stats } from "@/components/ui";
import { usePlayerData } from "@/lib/api";
import { byBirthday, daysUntil } from "@/lib/birthdays";
import { colors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";

export default function Account() {
  const query = usePlayerData<Overview>("/overview");
  const goals = usePlayerData<{ goals: GoalSummary[] }>("/goals").data?.goals;
  const now = useNow(60_000);
  return (
    <Screen main title="Account">
      <Loaded query={query}>
        {({ problem, stats, characters, wallet, near }) => {
          const next = byBirthday(characters)[0];
          const coin = wallet?.find((c) => c.isCoin);
          const has = (value: number | null): value is number => value !== null;
          return (
            <>
              <Problem>{problem}</Problem>
              <Card>
                <Stats
                  stats={[
                    has(stats.achievementPoints) && ["Achievements", number(stats.achievementPoints)],
                    has(stats.masteryPoints) && ["Mastery", number(stats.masteryPoints)],
                    has(stats.fractalLevel) && ["Fractal level", number(stats.fractalLevel)],
                    has(stats.wvwRank) && ["WvW rank", number(stats.wvwRank)],
                    has(stats.age) && ["Played", hours(stats.age)],
                    stats.created !== null && ["Since", String(new Date(stats.created).getFullYear())],
                  ]}
                />
              </Card>
              <Menu
                rows={[
                  [
                    "/account/characters",
                    PeopleIcon,
                    "Characters",
                    characters.length ? `${characters.length} on this account` : "Gear, builds and bags",
                  ],
                  [
                    "/account/birthdays",
                    CakeIcon,
                    "Birthdays",
                    next ? `${next.name}: ${daysUntil(next.birthday.at, now).toLowerCase()}` : "When each gift arrives",
                  ],
                  [
                    "/account/goals",
                    GoalIcon,
                    "Goals",
                    goals?.length
                      ? `Working on ${goals.length === 1 ? goals[0]!.item.name : `${goals.length} items`}`
                      : "Plan what to craft and what's missing",
                  ],
                  [
                    "/account/achievements",
                    TrophyIcon,
                    "Achievements",
                    near.length ? `Closest: ${near[0]!.name}` : "What's done and what's left",
                  ],
                  ["/account/progress", ChartIcon, "Progress", "What you earned each time you played"],
                ]}
              />
              <Menu
                rows={[
                  ["/account/storage", ChestIcon, "Bank & storage", "Bank, materials and shared slots"],
                  [
                    "/account/wallet",
                    CoinIcon,
                    "Wallet",
                    coin ? `${number(Math.floor(coin.amount / 10_000))} gold and other currencies` : "Your currencies",
                  ],
                  ["/account/value", TradeIcon, "Account value", "What you own is worth, and what to sell"],
                ]}
              />
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

const Menu = ({ rows }: { rows: [to: Href, Icon: typeof ChartIcon, title: string, note: string][] }) => (
  <Card>
    <View>
      {rows.map(([to, Icon, title, note], i) => (
        <Row
          key={title}
          last={i === rows.length - 1}
          onPress={() => router.push(to)}
          left={
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 8,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.plum,
              }}
            >
              <Icon size={25} color={colors.ribbon} />
            </View>
          }
        >
          <Text kind="strong">{title}</Text>
          <Text kind="small" numberOfLines={1}>
            {note}
          </Text>
        </Row>
      ))}
    </View>
  </Card>
);
