import { startAlertLoop } from "./alerts/alerts.js";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { loadRecipes } from "./goals/recipes.js";
import { warmUp } from "./gw2/gamedata.js";
import { startSyncLoop } from "./gw2/sync.js";
import { db } from "./lib/db.js";

const server = createApp().listen(config.PORT, (err) => {
  // Express 5 reports a busy port here instead of throwing.
  if (err) throw err;
  console.log(`Wayfinder is listening on port ${config.PORT}`);
});
const stopSync = startSyncLoop();
const stopAlerts = startAlertLoop();
warmUp()
  .then(loadRecipes)
  .catch((err) => console.warn("Couldn't load game data:", err.message));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopSync();
    stopAlerts();
    server.close(() => void db.$disconnect().then(() => process.exit(0)));
  });
}
