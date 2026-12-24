import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { ZodError } from "zod";
import { loadSession, requireSameOrigin } from "./auth/sessions.js";
import { config } from "./config.js";
import { icons } from "./gw2/icons.js";
import { tiles } from "./gw2/tiles.js";
import { db } from "./lib/db.js";
import { HttpError } from "./lib/errors.js";
import { announcementRoutes } from "./routes/announcements.js";
import { accounts } from "./routes/accounts.js";
import { adminRoutes } from "./routes/admin.js";
import { authRoutes } from "./routes/auth.js";
import { alertRoutes } from "./routes/alerts.js";
import { mapRoutes } from "./routes/map.js";
import { achievementRoutes, eventRoutes } from "./routes/tracking.js";
import { tradingPostRoutes } from "./routes/tradingpost.js";
import { usageRoutes } from "./routes/usage.js";

const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");

export function createApp() {
  const app = express();
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(helmet());

  app.get("/healthz", async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });
  app.use("/icons", icons);
  app.use("/tiles", tiles);

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.use(
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Slow down a little and try again." },
    }),
  );
  api.use(requireSameOrigin, express.json({ limit: "10kb" }), loadSession);
  api.use("/auth", authRoutes());
  api.use("/accounts", accounts);
  api.use("/admin", adminRoutes());
  api.use("/announcements", announcementRoutes);
  api.use("/usage", usageRoutes());
  api.use("/events", eventRoutes);
  api.use("/map", mapRoutes);
  api.use("/achievements", achievementRoutes);
  api.use("/alerts", alertRoutes);
  api.use("/trading-post", tradingPostRoutes);
  api.use(() => {
    throw new HttpError(404, "Not found.");
  });
  app.use("/api", api);

  if (existsSync(clientDir)) {
    app.use(express.static(clientDir, { index: false }));
    app.get("/{*path}", (_req, res) => res.sendFile(path.join(clientDir, "index.html")));
  }

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    if (err instanceof ZodError) {
      return void res
        .status(400)
        .json({ error: err.issues[0]?.message ?? "Check what you entered.", field: err.issues[0]?.path.join(".") });
    }
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    const status = (err as { status?: number }).status;
    if (status && status >= 400 && status < 500)
      return void res.status(status).json({ error: "That request couldn't be read." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side." });
  });
  return app;
}
