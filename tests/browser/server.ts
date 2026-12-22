import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "../../src/app.ts";
import { migrate } from "../../src/db/migrate.ts";
import { database } from "../../src/db/pool.ts";
import { Store } from "../../src/db/repositories.ts";
import { GitHubApps } from "../../src/github/registry.ts";
import { GitHubService } from "../../src/github/service.ts";
import { RuntimeLogger } from "../../src/observability/logs.ts";
import { ReviewService } from "../../src/review-bot/service.ts";
import { SetupService } from "../../src/setup/service.ts";
import { TelegramPoller } from "../../src/telegram/polling.ts";
import { ReleaseUpdates } from "../../src/updates/releases.ts";
import { githubTransport } from "../github-fixture.ts";

const rootUrl = process.env.TEST_DATABASE_URL;
if (!rootUrl) throw Error("TEST_DATABASE_URL required");
const browserPort = Number(process.env.BROWSER_PORT ?? 3107);
const browserOrigin = `http://127.0.0.1:${browserPort}`;
const browserDbPath =
  process.env.BROWSER_DB_PATH ?? join(tmpdir(), "telo-browser-3107-db.json");
const root = database(rootUrl);
const name = `telo_browser_${randomUUID().replaceAll("-", "")}`;
await root.query(`CREATE DATABASE ${name}`);
const parsed = new URL(rootUrl);
parsed.pathname = `/${name}`;
const pool = database(parsed.toString());
await migrate(pool);
await mkdir("test-results", { recursive: true });
await writeFile(browserDbPath, JSON.stringify({ url: parsed.toString() }), {
  mode: 0o600,
});
const log = new RuntimeLogger(pool, "app", () => {});
const store = new Store(pool, log);
log.write("app_started");
const modelRefreshCounts = new Map<string, number>();
const setup = new SetupService(
  store,
  "ab".repeat(32),
  browserOrigin,
  (token) => ({
    async call<T>(method: string) {
      return (
        method === "getUpdates"
          ? []
          : method === "getMe"
            ? {
                id: token.startsWith("888:") ? 888 : 999,
                is_bot: true,
                username: token.startsWith("888:")
                  ? "other_fixture_bot"
                  : "fixture_bot",
                can_read_all_group_messages: true,
              }
            : { url: "" }
      ) as T;
    },
  }),
  process.env.BROWSER_TELEGRAM_TRANSPORT === "polling" ? "polling" : "webhook",
  async (input, init) => {
    const key = new Headers(init?.headers).get("authorization");
    if (key === "Bearer fixture-bad-key")
      return Response.json({ error: "fixture auth error" }, { status: 401 });
    if (key?.startsWith("Bearer fixture-refresh-")) {
      const count = (modelRefreshCounts.get(key) ?? 0) + 1;
      modelRefreshCounts.set(key, count);
      return Response.json({
        data: [
          { id: "gpt-4.1-mini" },
          { id: "gpt-4.1" },
          { id: "team/custom-model" },
          ...(count > 1
            ? [{ id: "team/refreshed-model", context_length: 65536 }]
            : []),
        ],
      });
    }
    if (input.endsWith("/api/pricing")) {
      if (input.includes("pricing-disabled.example"))
        return Response.json({ success: false }, { status: 403 });
      return Response.json({
        success: true,
        group_ratio: { default: 1, vip: 0.5 },
        data: [
          {
            model_name: "team/custom-model",
            quota_type: 0,
            model_ratio: 0.2,
            completion_ratio: 1.5,
            cache_ratio: 0.1,
            enable_group: ["default", "vip"],
          },
        ],
      });
    }
    if (input.includes("openrouter.ai"))
      return Response.json({
        data: [
          {
            id: "deepseek/fixture",
            context_length: 131072,
            top_provider: { max_completion_tokens: 8192 },
            pricing: {
              prompt: "0.0000003",
              completion: "0.0000012",
              input_cache_read: "0.000000006",
            },
          },
          { id: "zero/fixture", pricing: { prompt: "0", completion: "0" } },
        ],
      });
    if (input.includes("api.deepseek.com"))
      return Response.json({
        data: [
          {
            id: "deepseek-flash",
            context_window: 1048576,
            max_output_tokens: 393216,
            input_modalities: ["text", "image"],
          },
        ],
      });
    return Response.json({
      data: [
        { id: "gpt-4.1-mini" },
        { id: "gpt-4.1" },
        { id: "team/custom-model" },
      ],
    });
  },
);
const shutdown = new AbortController();
const polling =
  setup.telegramTransport === "polling"
    ? new TelegramPoller(store, setup).run(shutdown.signal)
    : Promise.resolve();
const baseGitHubTransport = githubTransport(undefined, 13);
const browserGitHubTransport: typeof fetch = (async (input, init) => {
  const url = String(input);
  if (url.includes("/app-manifests/fixture-manifest-code-2/conversions")) {
    const res = await baseGitHubTransport(
      "https://api.github.com/app-manifests/fixture-manifest-code/conversions",
      init,
    );
    const body = (await res.json()) as Record<string, unknown>;
    return Response.json({
      ...body,
      id: 124,
      slug: "telo-fixture-2",
      client_id: "Iv1.fixture200000000",
      client_secret: "fixture-client-secret-2",
      webhook_secret: "fixture-webhook-secret-2-0123456789",
    });
  }
  if (url === "https://github.com/login/oauth/access_token") {
    const parsed = JSON.parse(String(init?.body ?? "{}"));
    if (
      parsed.client_id === "Iv1.fixture200000000" &&
      parsed.client_secret === "fixture-client-secret-2"
    ) {
      return Response.json({ access_token: "ghu_fixture_user_secret" });
    }
  }
  if (url.startsWith("https://api.github.com/user/installations?")) {
    const res = await baseGitHubTransport(input, init);
    const body = (await res.json()) as {
      installations: Record<string, unknown>[];
    };
    return Response.json({
      installations: [
        ...body.installations,
        {
          id: 502,
          app_id: 124,
          account: { login: "independent-org" },
          suspended_at: null,
        },
      ],
    });
  }
  if (
    url.startsWith(
      "https://api.github.com/user/installations/502/repositories?",
    )
  ) {
    return baseGitHubTransport(
      url.replace("/installations/502/", "/installations/501/"),
      init,
    );
  }
  if (url === "https://api.github.com/app/installations/502/access_tokens") {
    return baseGitHubTransport(
      "https://api.github.com/app/installations/501/access_tokens",
      init,
    );
  }
  return baseGitHubTransport(input, init);
}) as typeof fetch;
const reviewApps = new GitHubApps(
  store,
  "ab".repeat(32),
  undefined,
  browserGitHubTransport,
);
const server = serve({
  fetch: createApp(
    store,
    setup,
    browserOrigin,
    undefined,
    new GitHubService(
      store,
      "ab".repeat(32),
      browserOrigin,
      new GitHubApps(store, "ab".repeat(32), undefined, browserGitHubTransport),
    ),
    "ab".repeat(32),
    undefined,
    new ReviewService(store, reviewApps, "ab".repeat(32), browserOrigin),
    new ReleaseUpdates(
      store,
      undefined,
      undefined,
      undefined,
      async () => new Response(null, { status: 404 }),
    ),
  ).fetch,
  hostname: "127.0.0.1",
  port: browserPort,
});
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  shutdown.abort();
  server.close(async () => {
    await polling;
    await log.close();
    await pool.end();
    await root.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await root.end();
    await rm(browserDbPath, { force: true });
  });
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
