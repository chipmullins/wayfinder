import { createMockApi, FULL_KEY, LIMITED_KEY } from "./server.js";

createMockApi().app.listen(4100, "127.0.0.1", () => {
  console.log("Mock GW2 API on http://127.0.0.1:4100");
  console.log(`  key with every permission:  ${FULL_KEY}`);
  console.log(`  key missing permissions:    ${LIMITED_KEY}`);
});
