import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: "test/global-setup.ts",
    // Test files share one database.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://wayfinder:wayfinder@localhost:5432/wayfinder_test",
      API_KEY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      GW2_API_BASE: "http://127.0.0.1:4199",
      GW2_RENDER_BASE: "http://127.0.0.1:4199",
      GW2_TILE_BASE: "http://127.0.0.1:4199",
      GW2_REQUESTS_PER_SECOND: "1000",
      ICON_CACHE_DIR: ".cache/test-icons",
    },
  },
});
