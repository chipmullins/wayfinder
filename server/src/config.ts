import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  DATABASE_URL: z.string().min(1),
  API_KEY_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64 encoded"),
  PORT: z.coerce.number().default(4000),
  APP_ORIGIN: z.url().default("http://localhost:5173"),
  ICON_CACHE_DIR: z.string().default(".cache/icons"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  GW2_REQUESTS_PER_SECOND: z.coerce.number().positive().default(4),
  // Only changed when running against the mock API.
  GW2_API_BASE: z.url().default("https://api.guildwars2.com"),
  GW2_RENDER_BASE: z.url().default("https://render.guildwars2.com"),
  GW2_TILE_BASE: z.url().default("https://tiles.guildwars2.com"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
  throw new Error(`Check your .env file:\n${problems.join("\n")}`);
}

export const config = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === "production",
  encryptionKey: Buffer.from(parsed.data.API_KEY_ENCRYPTION_KEY, "base64"),
};
