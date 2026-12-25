import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { completePasswordReset, issuePasswordReset, RESET_TTL_MINUTES } from "../src/auth/resets.js";
import { setDisabled } from "../src/auth/users.js";
import { makeTestApp, PASSWORD, seedUser, signedInAgent, type TestContext } from "./helpers.js";

type Agent = Awaited<ReturnType<typeof signedInAgent>>;
const NEW_PASSWORD = "a brand new passphrase";

describe("password reset", () => {
  let ctx: TestContext;
  let admin: Agent;
  let adminId: number;
  let userId: number;

  const issue = async (id = userId): Promise<{ token: string; expiresAt: string; resetPath: string }> => {
    const response = await admin.post(`/api/admin/users/${id}/password-reset`);
    expect(response.status).toBe(201);
    return response.body;
  };
  const reset = (token: string, password: string = NEW_PASSWORD) => request(ctx.app).post("/api/auth/reset-password").send({ token, password });
  const login = (password: string, email = "user@example.com") => request(ctx.app).post("/api/auth/login").send({ email, password });

  beforeEach(async () => {
    ctx = makeTestApp();
    adminId = (await seedUser(ctx, "admin@example.com", "admin")).id;
    userId = (await seedUser(ctx, "user@example.com", "client")).id;
    await seedUser(ctx, "mod@example.com", "moderator");
    admin = await signedInAgent(ctx, "admin@example.com");
  });

  describe("issuing a link", () => {
    it("gives the admin a one-hour link and stores only a hash of it", async () => {
      const before = Date.now();
      const link = await issue();
      expect(link.token.length).toBeGreaterThanOrEqual(40);
      expect(link.resetPath).toBe(`/reset?token=${link.token}`);
      expect(Math.abs(Date.parse(link.expiresAt) - (before + RESET_TTL_MINUTES * 60_000))).toBeLessThan(60_000);
      const row = ctx.db.prepare("SELECT token_hash, created_by_user_id FROM password_resets").get() as { token_hash: string; created_by_user_id: number };
      expect(row.token_hash).not.toBe(link.token);
      expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(row.created_by_user_id).toBe(adminId);
    });

    it("is for admins only", async () => {
      expect((await request(ctx.app).post(`/api/admin/users/${userId}/password-reset`)).status).toBe(401);
      for (const email of ["user@example.com", "mod@example.com"]) {
        const agent = await signedInAgent(ctx, email);
        expect((await agent.post(`/api/admin/users/${userId}/password-reset`)).status).toBe(403);
      }
      expect(ctx.db.prepare("SELECT COUNT(*) AS n FROM password_resets").get()).toEqual({ n: 0 });
    });

    it("rejects unknown and malformed user ids", async () => {
      expect((await admin.post("/api/admin/users/9999/password-reset")).status).toBe(404);
      expect((await admin.post("/api/admin/users/abc/password-reset")).status).toBe(400);
    });

    it("cancels any earlier unused link for the same person", async () => {
      const first = await issue();
      const second = await issue();
      expect((await reset(first.token)).body.error.code).toBe("invalid_reset_token");
      expect((await reset(second.token)).status).toBe(200);
    });
  });

  describe("using a link", () => {
    it("sets the new password and retires the old one", async () => {
      const { token } = await issue();
      const response = await reset(token);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ok: true });
      expect((await login(PASSWORD)).status).toBe(401);
      expect((await login(NEW_PASSWORD)).status).toBe(200);
    });

    it("signs the person out everywhere", async () => {
      const session = await signedInAgent(ctx, "user@example.com");
      expect((await session.get("/api/auth/me")).status).toBe(200);
      await reset((await issue()).token);
      expect((await session.get("/api/auth/me")).status).toBe(401);
    });

    it("works once only, and a used link looks the same as a made-up one", async () => {
      const { token } = await issue();
      expect((await reset(token)).status).toBe(200);
      const reused = await reset(token, "yet another passphrase");
      const invented = await reset("x".repeat(43), "yet another passphrase");
      expect(reused.status).toBe(400);
      expect(reused.body).toEqual(invented.body);
      expect(reused.body.error.code).toBe("invalid_reset_token");
      expect((await login(NEW_PASSWORD)).status).toBe(200);
    });

    it("refuses a weak password without using up the link", async () => {
      const { token } = await issue();
      for (const password of ["short", "x".repeat(73), ""]) expect((await reset(token, password)).status).toBe(400);
      expect((await reset(token)).status).toBe(200);
    });

    it("validates the request body", async () => {
      for (const body of [{}, { token: "short", password: NEW_PASSWORD }, { token: "x".repeat(43) }, { token: 5, password: NEW_PASSWORD }, { token: "x".repeat(43), password: 123 }]) {
        expect((await request(ctx.app).post("/api/auth/reset-password").send(body)).status).toBe(400);
      }
    });

    it("lets a disabled account reset its password but not sign in", async () => {
      setDisabled(ctx.db, userId, true);
      expect((await reset((await issue()).token)).status).toBe(200);
      expect((await login(NEW_PASSWORD)).status).toBe(401);
    });

    it("is rate limited like login", async () => {
      const limited = makeTestApp({ LOGIN_RATE_LIMIT_MAX: "3" });
      const attempt = () => request(limited.app).post("/api/auth/reset-password").send({ token: "x".repeat(43), password: NEW_PASSWORD });
      for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(400);
      const blocked = await attempt();
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe("rate_limited");
    });
  });

  describe("expiry", () => {
    it("stops working at the expiry time but works just before", async () => {
      const issuedAt = new Date("2026-01-01T10:00:00.000Z");
      const { token, expiresAt } = issuePasswordReset(ctx.db, adminId, userId, issuedAt);
      expect(expiresAt).toBe("2026-01-01T11:00:00.000Z");
      await expect(completePasswordReset(ctx.db, token, NEW_PASSWORD, 4, new Date(expiresAt))).rejects.toMatchObject({ code: "invalid_reset_token" });
      await expect(completePasswordReset(ctx.db, token, NEW_PASSWORD, 4, new Date(Date.parse(expiresAt) - 1))).resolves.toBeUndefined();
    });

    it("rejects a link that expired long ago over HTTP", async () => {
      const { token } = issuePasswordReset(ctx.db, adminId, userId, new Date(Date.now() - 2 * 3_600_000));
      const response = await reset(token);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("invalid_reset_token");
    });
  });

  it("records who issued the link and who used it", async () => {
    await reset((await issue()).token);
    const rows = ctx.db.prepare("SELECT action, actor_user_id, target_id FROM audit_log WHERE action LIKE 'user.password_reset%' ORDER BY id").all();
    expect(rows).toEqual([
      { action: "user.password_reset_issued", actor_user_id: adminId, target_id: userId },
      { action: "user.password_reset_completed", actor_user_id: userId, target_id: userId },
    ]);
  });
});
