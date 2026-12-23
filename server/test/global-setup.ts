import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";

export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://wayfinder:wayfinder@localhost:5432/wayfinder_test";
  // The tests empty every table, so refuse to run against anything else.
  if (!new URL(url).pathname.endsWith("_test"))
    throw new Error("TEST_DATABASE_URL must name a database ending in _test");
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
    shell: process.platform === "win32",
  });
  rmSync(".cache/test-icons", { recursive: true, force: true });
}
