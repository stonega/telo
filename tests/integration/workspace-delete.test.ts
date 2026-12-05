import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { claim, login } from "../../src/admin/auth.ts";
import { createApp } from "../../src/app.ts";
import { migrate } from "../../src/db/migrate.ts";
import { database } from "../../src/db/pool.ts";
import { Store } from "../../src/db/repositories.ts";
import { settingsSchema } from "../../src/domain.ts";
import { SetupService } from "../../src/setup/service.ts";
import { enrollOwner } from "../../src/workspaces/service.ts";

const baseUrl = process.env.TEST_DATABASE_URL;
const describeDb = baseUrl ? describe : describe.skip;
const origin = "http://localhost:3000";

describeDb("DELETE /api/admin/workspaces/:id", () => {
  let pool: Pool;
  let adminPool: Pool;
  let dbName: string;
  let store: Store;
  let setup: SetupService;
  let app: ReturnType<typeof createApp>;
  let adminId: string;
  let cookie: string;
  let csrf: string;
  const encryptionKey = "ab".repeat(32);

  beforeAll(async () => {
    if (!baseUrl) return;
    const parsed = new URL(baseUrl);
    dbName = `telo_del_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    adminPool = database(baseUrl);
    await adminPool.query(`CREATE DATABASE ${dbName}`);
    parsed.pathname = `/${dbName}`;
    pool = database(parsed.toString());
    await migrate(pool);
    store = new Store(pool, undefined, encryptionKey);
    setup = new SetupService(store, encryptionKey, origin, (token) => ({
      async call<T>(method: string) {
        const botId = token.split(":")[0] ?? "100";
        if (method === "getMe")
          return {
            id: Number(botId),
            is_bot: true,
            username: `fixture_${botId}_bot`,
          } as T;
        return true as T;
      },
    }));
    app = createApp({ store, setup, origin, encryptionKey });
    await claim(pool, "delete-admin", "a long test password");
    adminId = (await pool.query("SELECT id FROM admins LIMIT 1")).rows[0].id;
    const auth = await login(pool, "delete-admin", "a long test password");
    cookie = `telo_session=${auth.raw}`;
    csrf = auth.csrf;
  });

  afterAll(async () => {
    await pool?.end();
    if (adminPool && dbName) {
      await adminPool.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1",
        [dbName],
      );
      await adminPool.query(`DROP DATABASE IF EXISTS ${dbName}`);
    }
    await adminPool?.end();
  });

  function request(path: string, method: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: {
        origin,
        cookie,
        "x-csrf-token": csrf,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  test("validates version and workspace name, deletes workspace, and removes chat bindings", async () => {
    const { id } = await setup.createWorkspace(
      { id: adminId, username: "delete-admin", operator: true },
      settingsSchema.parse({ name: "Disposable Team", timezone: "UTC" }),
    );
    await store.change(id, async (w, sql) => {
      enrollOwner(w, "101");
      await sql.query(
        "INSERT INTO chat_bindings(chat_id, workspace_id) VALUES($1, $2)",
        ["-100999", w.id],
      );
    });

    const wrongName = await request(`/api/admin/workspaces/${id}`, "DELETE", {
      version: 1,
      name: "Wrong Name",
    });
    expect(wrongName.status).toBe(400);
    expect(await wrongName.json()).toMatchObject({
      error: "workspace_name_mismatch",
    });

    const staleVersion = await request(
      `/api/admin/workspaces/${id}`,
      "DELETE",
      {
        version: 99,
        name: "Disposable Team",
      },
    );
    expect(staleVersion.status).toBe(409);
    expect(await staleVersion.json()).toMatchObject({
      error: "version_conflict",
    });

    const ok = await request(`/api/admin/workspaces/${id}`, "DELETE", {
      version: 1,
      name: "Disposable Team",
    });
    expect(ok.status).toBe(200);
    const payload = (await ok.json()) as {
      ok: boolean;
      deletion: { requestedAt: string };
    };
    expect(payload.ok).toBe(true);
    expect(payload.deletion.requestedAt).toBeTruthy();

    const listRes = await request("/api/admin/workspaces", "GET");
    expect(listRes.status).toBe(200);
    const list = (await listRes.json()) as { id: string }[];
    expect(list.some((w) => w.id === id)).toBe(false);

    const settingsRes = await request(
      `/api/admin/workspaces/${id}/settings`,
      "GET",
    );
    expect(settingsRes.status).toBe(403);

    const bindings = await pool.query(
      "SELECT 1 FROM chat_bindings WHERE workspace_id=$1",
      [id],
    );
    expect(bindings.rowCount).toBe(0);

    const stored = await store.read(id);
    expect(stored.deletion?.requestedAt).toBe(payload.deletion.requestedAt);
  });

  test("releases dedicated workspace bot on deletion and allows a new workspace to reuse it", async () => {
    const admin = { id: adminId, username: "delete-admin", operator: true };
    const first = await setup.createWorkspace(
      admin,
      settingsSchema.parse({ name: "Bot Owner", timezone: "UTC" }),
    );
    await setup.saveWorkspaceBot(admin, first.id, {
      version: 1,
      botToken: "7001:fixture-bot-token",
    });

    const second = await setup.createWorkspace(
      admin,
      settingsSchema.parse({ name: "Bot Replacement", timezone: "UTC" }),
    );
    await expect(
      setup.saveWorkspaceBot(admin, second.id, {
        version: 1,
        botToken: "7001:fixture-bot-token",
      }),
    ).rejects.toThrow("telegram_bot_already_assigned");

    const del = await request(`/api/admin/workspaces/${first.id}`, "DELETE", {
      version: (await store.read(first.id)).version,
      name: "Bot Owner",
    });
    expect(del.status).toBe(200);

    const released = await pool.query<{
      bot: unknown;
      credential: string | null;
      webhook_secret: string | null;
      active: boolean;
      webhook_ready: boolean;
    }>(
      "SELECT bot, credential, webhook_secret, active, webhook_ready FROM workspace_telegram_bots WHERE workspace_id=$1",
      [first.id],
    );
    expect(released.rows[0]).toEqual({
      bot: null,
      credential: null,
      webhook_secret: null,
      active: false,
      webhook_ready: false,
    });

    await setup.saveWorkspaceBot(admin, second.id, {
      version: 1,
      botToken: "7001:fixture-bot-token",
    });
    const reassigned = await store.deployment(undefined, {
      workspaceId: second.id,
    });
    expect(reassigned.bot?.id).toBe("7001");
  });

  test("reclaims bot from an already-deleted workspace row and from a deleted legacy workspace", async () => {
    const admin = { id: adminId, username: "delete-admin", operator: true };
    const staleDedicated = await setup.createWorkspace(
      admin,
      settingsSchema.parse({ name: "Stale Dedicated", timezone: "UTC" }),
    );
    await setup.saveWorkspaceBot(admin, staleDedicated.id, {
      version: 1,
      botToken: "7002:fixture-bot-token",
    });
    // Simulate a workspace already marked deleted without clearing workspace_telegram_bots
    // (e.g., Telegram-approved deletion before sweep, or pre-fix deleted workspace).
    await store.change(staleDedicated.id, (w) => {
      w.deletion = {
        requestedAt: new Date().toISOString(),
        providerState: "none",
      };
    });

    const replacement = await setup.createWorkspace(
      admin,
      settingsSchema.parse({ name: "Fresh Dedicated", timezone: "UTC" }),
    );
    await setup.saveWorkspaceBot(admin, replacement.id, {
      version: 1,
      botToken: "7002:fixture-bot-token",
    });
    expect(
      (await store.deployment(undefined, { workspaceId: replacement.id })).bot
        ?.id,
    ).toBe("7002");

    // Simulate a pre-fix deleted legacy workspace whose bot still sits on global deployment.
    const d = await store.deployment();
    await setup.saveCredentials(admin, {
      version: d.version,
      botToken: "7003:fixture-legacy-bot-token",
    });
    expect((await store.deployment()).bot?.id).toBe("7003");

    const next = await setup.createWorkspace(
      admin,
      settingsSchema.parse({ name: "After Legacy Delete", timezone: "UTC" }),
    );
    await setup.saveWorkspaceBot(admin, next.id, {
      version: 1,
      botToken: "7003:fixture-legacy-bot-token",
    });
    expect(
      (await store.deployment(undefined, { workspaceId: next.id })).bot?.id,
    ).toBe("7003");
    expect((await store.deployment()).bot).toBeUndefined();
    expect((await store.deployment()).credentials.bot).toBeUndefined();
  });
});
