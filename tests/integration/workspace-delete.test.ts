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
    setup = new SetupService(store, encryptionKey, origin);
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
});
