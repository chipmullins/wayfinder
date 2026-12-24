import { useCallback, useSyncExternalStore } from "react";
import { serverNow } from "./api";

interface Ticker {
  now: number;
  listeners: Set<() => void>;
  timer?: ReturnType<typeof setInterval>;
}
const tickers = new Map<number, Ticker>();

function tickerFor(every: number): Ticker {
  const known = tickers.get(every);
  if (known) return known;
  const ticker: Ticker = { now: serverNow(), listeners: new Set() };
  tickers.set(every, ticker);
  return ticker;
}

/** The time, updated every so often. Everything that ticks at the same pace shares one timer. */
export function useNow(every = 1000): number {
  const ticker = tickerFor(every);
  const subscribe = useCallback(
    (listener: () => void) => {
      ticker.listeners.add(listener);
      ticker.timer ??= setInterval(() => {
        ticker.now = serverNow();
        ticker.listeners.forEach((tell) => tell());
      }, every);
      ticker.now = serverNow();
      return () => {
        ticker.listeners.delete(listener);
        if (ticker.listeners.size) return;
        clearInterval(ticker.timer);
        ticker.timer = undefined;
      };
    },
    [ticker, every],
  );
  return useSyncExternalStore(subscribe, () => ticker.now);
}
