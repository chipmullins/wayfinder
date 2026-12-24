import * as Updates from "expo-updates";
import { useEffect } from "react";
import { AppState } from "react-native";

const AWAY = 10 * 60_000;
const CHECK_EVERY = 60 * 60_000;

/**
 * Expo looks for an update when the app starts. Phones keep apps open for days, so this looks again
 * when someone comes back, and starts the new version if they were away long enough not to notice.
 */
export function useUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let leftAt = Date.now();
    let checkedAt = Date.now();
    let waiting = false;
    const app = AppState.addEventListener("change", async (state) => {
      if (state === "background") leftAt = Date.now();
      if (state !== "active") return;
      try {
        if (waiting && Date.now() - leftAt > AWAY) return await Updates.reloadAsync();
        if (waiting || Date.now() - checkedAt < CHECK_EVERY) return;
        checkedAt = Date.now();
        if ((await Updates.checkForUpdateAsync()).isAvailable) waiting = (await Updates.fetchUpdateAsync()).isNew;
      } catch {
        // No connection right now. The next return tries again.
      }
    });
    return () => app.remove();
  }, []);
}
