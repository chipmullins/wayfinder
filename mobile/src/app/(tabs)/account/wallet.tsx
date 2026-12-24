import { View } from "react-native";
import { number } from "@shared/format";
import type { Currency } from "@shared/types";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Coins, Icon, Loaded, Problem, Row, openWiki } from "@/components/ui";
import { usePlayerData } from "@/lib/api";
import { closeSheet, showSheet } from "@/lib/overlay";

const Amount = ({ currency: { isCoin, amount } }: { currency: Currency }) => (
  <Text kind="strong">{isCoin ? <Coins copper={amount} /> : number(amount)}</Text>
);

const openCurrency = (currency: Currency) =>
  showSheet(
    currency.name,
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingRight: 40 }}>
        <Icon src={currency.icon} name={currency.name} size={48} />
        <View style={{ flex: 1 }}>
          <Text kind="heading">{currency.name}</Text>
          <Amount currency={currency} />
        </View>
      </View>
      {!!currency.description && <Text>{currency.description}</Text>}
      <Button
        onPress={() => {
          closeSheet();
          openWiki(currency.name);
        }}
      >
        Open on the wiki
      </Button>
    </>,
  );

export default function Wallet() {
  const query = usePlayerData<{ problem: string | null; currencies: Currency[] }>("/wallet");
  return (
    <Screen title="Wallet">
      <Loaded query={query}>
        {({ problem, currencies }) => (
          <>
            <Problem>{problem}</Problem>
            {currencies.length > 0 && (
              <Card>
                <View>
                  {currencies.map((currency, i) => (
                    <Row
                      key={currency.id}
                      last={i === currencies.length - 1}
                      left={<Icon src={currency.icon} name={currency.name} size={32} />}
                      right={<Amount currency={currency} />}
                      onPress={() => openCurrency(currency)}
                    >
                      {currency.name}
                    </Row>
                  ))}
                </View>
              </Card>
            )}
          </>
        )}
      </Loaded>
    </Screen>
  );
}
