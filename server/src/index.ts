import { startAlertLoop } from "./alerts/alerts.js";
import { startReminderLoop } from "./alerts/reminders.js";
import { startTradingLoops } from "./alerts/watches.js";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { loadRecipes } from "./goals/recipes.js";
import { warmUp } from "./gw2/gamedata.js";
import { loadTradeable } from "./gw2/prices.js";
import { startSyncLoop } from "./gw2/sync.js";
import { db } from "./lib/db.js";
import { startUsageCleanup } from "./usage/cleanup.js";
import { worldMap } from "./views/map.js";

const server = createApp().listen(config.PORT, (err) => {
  // Express 5 reports a busy port here instead of throwing.
  if (err) throw err;
  console.log(`Mistlog is listening on port ${config.PORT}`);
});
const stopSync = startSyncLoop();
const stopAlerts = startAlertLoop();
const stopTrading = startTradingLoops();
const stopReminders = startReminderLoop();
const stopCleanup = startUsageCleanup();
warmUp()
  .then(loadRecipes)
  .then(loadTradeable)
  .then(worldMap)
  .catch((err) => console.warn("Couldn't load game data:", err.message));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopSync();
    stopAlerts();
    stopTrading();
    stopReminders();
    stopCleanup();
    server.close(() => void db.$disconnect().then(() => process.exit(0)));
  });
}
