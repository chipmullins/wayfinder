import { Card, CurrencyRow, Loaded, Notice, PageTitle } from "../components/ui";
import { usePlayerData } from "../lib/api";
import type { Currency } from "../lib/types";

export function WalletPage() {
  const query = usePlayerData<{ problem: string | null; currencies: Currency[] }>("/wallet");
  return (
    <>
      <PageTitle>Wallet</PageTitle>
      <Loaded query={query}>
        {({ problem, currencies }) => (
          <>
            {problem && <Notice>{problem}</Notice>}
            {currencies.length > 0 && (
              <Card>
                <ul className="currencies wide">
                  {currencies.map((c) => (
                    <CurrencyRow key={c.id} currency={c} />
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}
      </Loaded>
    </>
  );
}
