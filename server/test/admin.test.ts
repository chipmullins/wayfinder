import { execFile } from "node:child_process";
import { promisify } from "node:util";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "../src/lib/db.js";

const PASSWORD = "correct horse battery";
let app: ReturnType<typeof createApp>;

afterAll(() => db.$disconnect());
beforeEach(async () => {
  await db.adminLog.deleteMany();
  await db.user.deleteMany();
  app = createApp();
});

function agent() {
  const a = request.agent(app);
  a.set("Origin", "http://localhost:5173");
  return a;
}
async function player(name: string) {
  const a = agent();
  const { body } = await a
    .post("/api/auth/signup")
    .send({ email: `${name}@example.com`, displayName: name, password: PASSWORD })
    .expect(201);
  return { a, id: body.user.id as string };
}
async function admin(name = "boss") {
  const user = await player(name);
  await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
  return user;
}
async function superAdmin(name = "chief") {
  const user = await admin(name);
  await db.user.update({ where: { id: user.id }, data: { isSuperAdmin: true } });
  return user;
}
const signIn = (name: string, password = PASSWORD) =>
  agent()
    .post("/api/auth/signin")
    .send({ email: `${name}@example.com`, password });
const signedIn = async (a: ReturnType<typeof agent>) => (await a.get("/api/auth/me")).body.user !== null;

describe("admin access", () => {
  it("turns away everyone who isn't an admin", async () => {
    const { a, id } = await player("ada");
    for (const path of ["stats", "log", "users", `users/${id}`]) {
      await agent().get(`/api/admin/${path}`).expect(401);
      await a.get(`/api/admin/${path}`).expect(403);
    }
    await a.put(`/api/admin/users/${id}/admin`).send({ isAdmin: true, password: PASSWORD }).expect(403);
    await a.post(`/api/admin/users/${id}/reset-link`).send({ password: PASSWORD }).expect(403);
    await a.delete(`/api/admin/users/${id}`).send({ password: PASSWORD }).expect(403);
  });
  it("can't be claimed at sign-up", async () => {
    const { body } = await agent()
      .post("/api/auth/signup")
      .send({ email: "a@example.com", displayName: "A", password: PASSWORD, isAdmin: true })
      .expect(201);
    expect(body.user.isAdmin).toBe(false);
  });
  it("ends as soon as the role is removed", async () => {
    const boss = await superAdmin();
    const other = await admin("other");
    await boss.a.put(`/api/admin/users/${other.id}/admin`).send({ isAdmin: false, password: PASSWORD }).expect(200);
    await other.a.get("/api/admin/stats").expect(403);
  });
  it("is granted from the command line", async () => {
    await player("ada");
    const run = (...args: string[]) =>
      promisify(execFile)("npx", ["tsx", "src/admin.ts", ...args], { shell: process.platform === "win32" });
    expect((await run("grant", "Ada@example.com")).stdout).toContain("is now an admin");
    expect((await db.user.findFirstOrThrow()).isAdmin).toBe(true);
    expect((await run("reset-link", "ada@example.com")).stdout).toContain("/reset#");
    expect((await run("grant-super", "ada@example.com")).stdout).toContain("is now a super admin");
    expect(await db.user.findFirstOrThrow()).toMatchObject({ isAdmin: true, isSuperAdmin: true });
    await run("revoke", "ada@example.com");
    expect(await db.user.findFirstOrThrow()).toMatchObject({ isAdmin: false, isSuperAdmin: false });
    await expect(run("grant", "nobody@example.com")).rejects.toThrow(/Nobody has signed up/);
  }, 30_000);
});

describe("stats and lists", () => {
  it("counts users by when they were last here", async () => {
    const { a } = await admin();
    const old = await player("old");
    const longAgo = new Date(Date.now() - 10 * 86_400_000);
    await db.user.update({ where: { id: old.id }, data: { lastSeenAt: longAgo, createdAt: longAgo } });
    const { body } = await a.get("/api/admin/stats").expect(200);
    expect(body.users).toMatchObject({ total: 2, newWeek: 1, newMonth: 2, withAccount: 0 });
    expect(body.active).toEqual({ online: 1, day: 1, week: 1, month: 2 });
    expect(body.signups).toHaveLength(30);
    expect(body.signups.at(-1).count).toBe(1);
    expect(body.signups.at(-11).count).toBe(1);
  });
  it("counts sync problems but not missing permissions", async () => {
    const { a, id } = await admin();
    await db.gw2Account.create({
      data: {
        userId: id,
        gw2Id: "G",
        name: "Boss.1234",
        encryptedKey: "secret",
        permissions: [],
        snapshots: {
          create: [
            { kind: "wallet", error: "API not active" },
            { kind: "bank", error: "permission:inventories" },
          ],
        },
      },
    });
    expect((await a.get("/api/admin/stats")).body.sync).toEqual({
      connected: 1,
      badKeys: 0,
      failing: [{ kind: "wallet", error: "API not active", accounts: 1 }],
    });
    const list = await a.get("/api/admin/users?q=boss.12").expect(200);
    expect(list.body.users[0].gw2Accounts).toEqual(["Boss.1234"]);
    const detail = await a.get(`/api/admin/users/${id}`).expect(200);
    expect(JSON.stringify([list.body, detail.body])).not.toMatch(/secret|encryptedKey|argon2/);
  });
  it("searches, filters and pages", async () => {
    const { a } = await admin();
    await db.user.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        email: `p${i}@example.com`,
        displayName: `Player ${i}`,
        passwordHash: "x",
      })),
    });
    const list = async (query: string) => (await a.get(`/api/admin/users?${query}`).expect(200)).body;
    const first = await list("sort=name");
    expect(first).toMatchObject({ total: 31, pages: 2 });
    const second = await list("sort=name&page=2");
    expect(new Set([...first.users, ...second.users].map((u) => u.id)).size).toBe(31);
    expect((await list("q=P17%40")).users.map((u: { displayName: string }) => u.displayName)).toEqual(["Player 17"]);
    expect((await list("q=%25")).total).toBe(0);
    expect((await list("filter=admins")).total).toBe(1);
    await a.get("/api/admin/users?filter=nope").expect(400);
  });
});

describe("managing users", () => {
  it("resets a password with a link that works once", async () => {
    const boss = await admin();
    const ada = await player("ada");
    await boss.a.post(`/api/admin/users/${ada.id}/reset-link`).send({ password: "wrong" }).expect(403);
    const make = async () =>
      (
        await boss.a.post(`/api/admin/users/${ada.id}/reset-link`).send({ password: PASSWORD }).expect(200)
      ).body.url.split("#")[1] as string;
    const replaced = await make();
    const token = await make();
    expect((await db.passwordReset.findFirstOrThrow()).id).not.toBe(token);
    const use = (t: string, newPassword = "a whole new phrase") =>
      agent().post("/api/auth/reset").send({ token: t, newPassword });
    await use(replaced).expect(400);
    await use(token, "short").expect(400);
    expect(await signedIn(ada.a)).toBe(true);
    const both = await Promise.all([use(token), use(token)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await signedIn(ada.a)).toBe(false);
    await signIn("ada").expect(401);
    await signIn("ada", "a whole new phrase").expect(200);
  });
  it("refuses a link that has expired", async () => {
    const boss = await admin();
    const ada = await player("ada");
    const { body } = await boss.a.post(`/api/admin/users/${ada.id}/reset-link`).send({ password: PASSWORD });
    await db.passwordReset.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await agent()
      .post("/api/auth/reset")
      .send({ token: body.url.split("#")[1], newPassword: "a whole new phrase" })
      .expect(400);
    await signIn("ada").expect(200);
  });
  it("suspends and unsuspends", async () => {
    const boss = await admin();
    const ada = await player("ada");
    await boss.a.put(`/api/admin/users/${ada.id}/suspended`).send({ suspended: true }).expect(200);
    expect(await signedIn(ada.a)).toBe(false);
    expect((await signIn("ada").expect(403)).body.error).toMatch(/suspended/);
    await signIn("ada", "wrong").expect(401);
    await boss.a.put(`/api/admin/users/${ada.id}/suspended`).send({ suspended: false }).expect(200);
    await signIn("ada").expect(200);
  });
  it("signs a user out everywhere", async () => {
    const boss = await admin();
    const ada = await player("ada");
    await boss.a.post(`/api/admin/users/${ada.id}/sign-out`).expect(200);
    expect(await signedIn(ada.a)).toBe(false);
  });
  it("deletes a user and keeps a record of it", async () => {
    const boss = await admin();
    const ada = await player("ada");
    await boss.a.delete(`/api/admin/users/${ada.id}`).send({ password: "wrong" }).expect(403);
    await boss.a.delete(`/api/admin/users/${ada.id}`).send({ password: PASSWORD }).expect(200);
    expect(await db.user.count()).toBe(1);
    await boss.a.get(`/api/admin/users/${ada.id}`).expect(404);
    expect((await boss.a.get("/api/admin/log")).body.log).toMatchObject([
      { action: "delete", adminName: "boss", targetName: "ada" },
    ]);
  });
  it("lets only super admins manage admins", async () => {
    const boss = await admin();
    const other = await admin("other");
    const ada = await player("ada");
    const password = PASSWORD;
    const detail = async (a: typeof boss.a, id: string) =>
      (await a.get(`/api/admin/users/${id}`).expect(200)).body.user;
    expect(await detail(boss.a, other.id)).toMatchObject({ canManage: false, canChangeRole: false });
    expect(await detail(boss.a, ada.id)).toMatchObject({ canManage: true, canChangeRole: false });
    await boss.a.put(`/api/admin/users/${ada.id}/admin`).send({ isAdmin: true, password }).expect(403);
    await boss.a.put(`/api/admin/users/${other.id}/admin`).send({ isAdmin: false, password }).expect(403);
    await boss.a.delete(`/api/admin/users/${other.id}`).send({ password }).expect(403);
    await boss.a.post(`/api/admin/users/${other.id}/reset-link`).send({ password }).expect(403);
    await boss.a.post(`/api/admin/users/${other.id}/sign-out`).expect(403);
    await boss.a.put(`/api/admin/users/${other.id}/suspended`).send({ suspended: true }).expect(403);

    const chief = await superAdmin();
    expect(await detail(chief.a, other.id)).toMatchObject({ canManage: true, canChangeRole: true });
    await chief.a.put(`/api/admin/users/${ada.id}/admin`).send({ isAdmin: true, password: "wrong" }).expect(403);
    await chief.a
      .put(`/api/admin/users/${ada.id}/admin`)
      .send({ isAdmin: true, isSuperAdmin: true, password })
      .expect(200);
    expect(await db.user.findUniqueOrThrow({ where: { id: ada.id } })).toMatchObject({
      isAdmin: true,
      isSuperAdmin: false,
    });
    await chief.a.put(`/api/admin/users/${other.id}/suspended`).send({ suspended: true }).expect(200);
    await chief.a.put(`/api/admin/users/${other.id}/admin`).send({ isAdmin: false, password }).expect(200);
    await chief.a.delete(`/api/admin/users/${boss.id}`).send({ password }).expect(200);
    expect(await signedIn(boss.a)).toBe(false);
  });
  it("protects super admins from themselves and each other", async () => {
    const chief = await superAdmin();
    const second = await superAdmin("second");
    const boss = await admin();
    const password = PASSWORD;
    for (const [by, id, status] of [
      [chief, chief.id, 400],
      [chief, second.id, 403],
      [boss, second.id, 403],
      [boss, boss.id, 400],
    ] as const) {
      await by.a.delete(`/api/admin/users/${id}`).send({ password }).expect(status);
      await by.a.post(`/api/admin/users/${id}/reset-link`).send({ password }).expect(status);
      await by.a.put(`/api/admin/users/${id}/suspended`).send({ suspended: true }).expect(status);
      const change = by.a.put(`/api/admin/users/${id}/admin`).send({ isAdmin: false, password });
      await change.expect(by === boss ? 403 : status);
    }
    expect((await chief.a.get("/api/auth/me")).body.user).toMatchObject({ isAdmin: true, isSuperAdmin: true });
  });
});
