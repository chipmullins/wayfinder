import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config } from "../config.js";
import { db } from "../lib/db.js";
import { describeBrowser, isBot, PAGES } from "../usage/pages.js";

const MAX_SECONDS = 12 * 3600;

const report = z.object({
  visit: z.uuid(),
  platform: z.enum(["web", "ios", "android"]),
  version: z
    .string()
    .regex(/^[\w.+-]{1,30}$/)
    .optional(),
  referrer: z
    .string()
    .max(100)
    .regex(/^[a-z0-9.-]+$/i)
    .optional()
    .catch(undefined),
  views: z
    .array(
      z.object({
        id: z.uuid(),
        // An app can be newer than the server, so a page we don't know is still a page view.
        page: z.enum([...PAGES, "other"]).catch("other"),
        seconds: z
          .number()
          .min(0)
          .transform((n) => Math.min(MAX_SECONDS, Math.round(n))),
      }),
    )
    .min(1)
    .max(50),
});

const ownHost = new URL(config.APP_ORIGIN).hostname;

function referringSite(host: string | undefined): string | null {
  const site = host?.toLowerCase().replace(/^www\./, "");
  return site && site !== ownHost.replace(/^www\./, "") ? site : null;
}

export function usageRoutes() {
  const usage = Router();
  usage.use(rateLimit({ windowMs: 60_000, limit: 120, message: { error: "Too many reports." } }));

  /** The same view is sent again as time goes by, so a repeat only updates how long it lasted. */
  usage.post("/", async (req, res) => {
    const { visit, platform, version, referrer, views } = report.parse(req.body);
    const userAgent = req.headers["user-agent"] ?? "";
    if (platform === "web" && isBot(userAgent)) return void res.status(204).end();
    const source = platform === "web" ? describeBrowser(userAgent) : { device: "Phone", browser: null };
    const now = new Date();
    await db.pageView.createMany({
      data: views.map((view) => ({
        ...view,
        ...source,
        visitId: visit,
        userId: req.user?.id ?? null,
        platform,
        version: version ?? null,
        referrer: referringSite(referrer),
        at: now,
        lastAt: now,
      })),
      skipDuplicates: true,
    });
    await Promise.all(
      views.map(({ id, seconds }) =>
        db.pageView.updateMany({
          where: { id, visitId: visit, seconds: { lt: seconds } },
          data: { seconds, lastAt: now },
        }),
      ),
    );
    res.status(204).end();
  });
  return usage;
}
