import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { claim, login } from "../../src/admin/auth.ts";
import { createApp } from "../../src/app.ts";
import { migrate } from "../../src/db/migrate.ts";
import { database } from "../../src/db/pool.ts";
import { Store } from "../../src/db/repositories.ts";
import type { Admin, Workspace } from "../../src/domain.ts";
import { Executor } from "../../src/jobs/execute.ts";
import type { ProviderCatalog } from "../../src/models/config.ts";
import type { ModelTransport } from "../../src/models/service.ts";
import { RuntimeLogger } from "../../src/observability/logs.ts";
import { encrypt, passwordHash } from "../../src/setup/credentials.ts";
import { SetupService } from "../../src/setup/service.ts";
import { createRun } from "../../src/workspaces/service.ts";
import { workspace } from "../fixtures.ts";

const rootUrl = process.env.TEST_DATABASE_URL;
(rootUrl ? describe : describe.skip)("shared model providers", () => {
  const root = database(rootUrl ?? "postgres://unused@localhost/unused");
  const name = `models_${randomUUID().replaceAll("-", "")}`;
  const origin = "http://localhost:3000",
    key = "ab".repeat(32);
  const endpoint = "/api/admin/operator/model-providers";
  let store: Store, setup: SetupService, app: ReturnType<typeof createApp>;
  let admin: Admin,
    another: Admin,
    w: Workspace,
    sibling: Workspace,
    foreign: Workspace;
  let auth: { raw: string; csrf: string },
    member: { raw: string; csrf: string };
  let status = 200,
    models = ["gpt-4.1-mini", "team/custom-model"];
  const requests: {
    url: string;
    authorization: string;
    redirect?: RequestRedirect;
  }[] = [];
  beforeAll(async () => {
    await root.query(`CREATE DATABASE ${name}`);
    const url = new URL(rootUrl ?? "");
    url.pathname = `/${name}`;
    store = new Store(database(url.toString()));
    await migrate(store.pool);
    auth = await claim(store.pool, "modelsoperator", "models test password");
    admin = {
      id: (
        await store.pool.query(
          "SELECT id FROM admins WHERE username='modelsoperator'",
        )
      ).rows[0].id,
      username: "modelsoperator",
      operator: true,
    };
    another = { id: randomUUID(), username: "otheroperator", operator: true };
    await store.pool.query(
      "INSERT INTO admins(id,username,password_hash,operator) VALUES($1,$2,$3,$4)",
      [
        another.id,
        another.username,
        await passwordHash("other test password"),
        true,
      ],
    );
    const memberId = randomUUID();
    await store.pool.query(
      "INSERT INTO admins(id,username,password_hash,operator) VALUES($1,'modelsmember',$2,false)",
      [memberId, await passwordHash("member test password")],
    );
    member = await login(store.pool, "modelsmember", "member test password");
    w = workspace();
    w.operatorId = admin.id;
    sibling = workspace();
    sibling.operatorId = admin.id;
    foreign = workspace();
    foreign.operatorId = another.id;
    for (const item of [w, sibling, foreign])
      await store.pool.query(
        "INSERT INTO workspaces(id,operator_id,data) VALUES($1,$2,$3)",
        [item.id, item.operatorId, JSON.stringify(item)],
      );
    const transport: ModelTransport = async (input, init) => {
      requests.push({
        url: String(input),
        authorization: new Headers(init?.headers).get("authorization") ?? "",
        redirect: init?.redirect,
      });
      return Response.json(
        status === 200
          ? { data: models.map((id) => ({ id })) }
          : { error: "provider-secret-must-not-escape" },
        { status },
      );
    };
    setup = new SetupService(
      store,
      key,
      origin,
      undefined,
      "webhook",
      transport,
    );
    app = createApp(store, setup, origin, undefined, undefined, key);
  });
  afterAll(async () => {
    await store?.pool.end();
    await root.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await root.end();
  });
  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    headers = {},
  ) =>
    app.request(path, {
      method,
      headers: {
        cookie: `telo_session=${auth.raw}`,
        origin,
        "x-csrf-token": auth.csrf,
        "content-type": "application/json",
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  let providerId = "";
  test("operators register encrypted providers and discover bounded models without exposing credentials", async () => {
    const catalog = await setup.models.catalog(admin);
    const response = await request(endpoint, "PUT", {
      version: catalog.version,
      name: "Team API",
      baseUrl: "https://models.example.test",
      apiKey: "fixture-provider-secret",
    });
    expect(response.status).toBe(200);
    const result = (await response.json()) as ProviderCatalog;
    providerId = result.providers[0]?.id ?? "";
    expect(result.providers[0]).toMatchObject({
      name: "Team API",
      baseUrl: "https://models.example.test/v1",
      apiKeyConfigured: true,
      models,
    });
    expect(JSON.stringify(result)).not.toContain("fixture-provider-secret");
    expect(requests.at(-1)).toEqual({
      url: "https://models.example.test/v1/models",
      authorization: "Bearer fixture-provider-secret",
      redirect: "error",
    });
    expect(JSON.stringify(await store.deployment())).not.toContain(
      "fixture-provider-secret",
    );
    expect((await setup.models.catalog(another)).providers).toEqual([]);
    expect(
      (await setup.models.workspace(admin, sibling.id)).providers[0]?.id,
    ).toBe(providerId);
  });
  test("access, CSRF and operator ownership apply to discovery, provider changes and selections", async () => {
    const catalog = await setup.models.catalog(admin);
    for (const headers of [
      { cookie: "" },
      { cookie: `telo_session=${member.raw}` },
    ]) {
      expect((await request(endpoint, "GET", undefined, headers)).status).toBe(
        headers.cookie ? 403 : 401,
      );
    }
    expect(
      (
        await request(
          endpoint,
          "PUT",
          { version: catalog.version },
          { "x-csrf-token": "wrong" },
        )
      ).status,
    ).toBe(403);
    await expect(
      setup.models.discover(another, {
        version: catalog.version,
        id: providerId,
        baseUrl: "https://models.example.test/v1",
      }),
    ).rejects.toThrow("model_provider_not_found");
    await expect(
      setup.models.saveChat(admin, foreign.id, {
        revision: 0,
        selection: { providerId, model: models[0] },
      }),
    ).rejects.toThrow("access_denied");
    await expect(
      setup.models.selected(foreign, { providerId, model: "gpt-4.1-mini" }),
    ).rejects.toThrow("model_provider_not_found");
  });
  test("a saved key cannot be sent to a new endpoint, and failed or stale saves preserve the provider", async () => {
    const catalog = await setup.models.catalog(admin);
    const before = requests.length;
    await expect(
      setup.models.discover(admin, {
        version: catalog.version,
        id: providerId,
        baseUrl: "https://other.example.test/v1",
      }),
    ).rejects.toThrow("new_endpoint_requires_api_key");
    expect(requests.length).toBe(before);
    status = 401;
    const response = await request(endpoint, "PUT", {
      version: catalog.version,
      id: providerId,
      name: "Replacement",
      baseUrl: "https://models.example.test/v1",
    });
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain(
      "provider-secret-must-not-escape",
    );
    status = 200;
    expect((await setup.models.catalog(admin)).providers[0]?.name).toBe(
      "Team API",
    );
    await expect(
      setup.models.save(admin, {
        version: catalog.version - 1,
        name: "stale",
        baseUrl: "https://models.example.test/v1",
        apiKey: "key",
      }),
    ).rejects.toThrow("version_conflict");
  });
  test("HTML and connection failures return safe JSON and preserve new and existing provider state", async () => {
    const catalog = await setup.models.catalog(admin);
    const lines: string[] = [];
    const htmlStore = new Store(
      store.pool,
      new RuntimeLogger(undefined, "app", (line) => lines.push(line)),
    );
    for (const upstreamStatus of [200, 502, "connect_timeout"] as const) {
      const htmlSetup = new SetupService(
        htmlStore,
        key,
        origin,
        undefined,
        "webhook",
        async () => {
          if (upstreamStatus === "connect_timeout")
            throw new TypeError("private-upstream-fixture", {
              cause: { code: "UND_ERR_CONNECT_TIMEOUT" },
            });
          return new Response(
            "<!DOCTYPE html><p>private-upstream-fixture</p>",
            {
              status: upstreamStatus,
              headers: { "content-type": "text/html" },
            },
          );
        },
      );
      const htmlApp = createApp(
        htmlStore,
        htmlSetup,
        origin,
        undefined,
        undefined,
        key,
      );
      for (const id of [undefined, providerId]) {
        const response = await htmlApp.request(endpoint, {
          method: "PUT",
          headers: {
            cookie: `telo_session=${auth.raw}`,
            origin,
            "x-csrf-token": auth.csrf,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            version: catalog.version,
            id,
            name: "Unsuccessful provider",
            type: "newapi",
            baseUrl: "https://models.example.test/v1/",
            apiKey: "fixture-provider-secret",
          }),
        });
        expect(response.status).toBe(502);
        expect(response.headers.get("content-type")).toContain(
          "application/json",
        );
        expect(await response.json()).toEqual({
          error:
            upstreamStatus === 200
              ? "model_discovery_invalid"
              : "model_discovery_failed",
        });
        expect(JSON.parse(lines.at(-1) ?? "{}")).toMatchObject({
          event: "request_failed",
          code:
            upstreamStatus === 200
              ? "model_discovery_invalid"
              : "model_discovery_failed",
        });
        expect(await setup.models.catalog(admin)).toEqual(catalog);
      }
    }
    expect(lines.join("\n")).not.toContain("private-upstream-fixture");
    expect(lines.join("\n")).not.toContain("fixture-provider-secret");
  });
  test("bot selection is workspace-specific and custom metadata is optional", async () => {
    const path = `/api/admin/workspaces/${w.id}/models`;
    expect(
      (
        await request(path, "PUT", {
          revision: 0,
          selection: { providerId, model: "missing-model" },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(path, "PUT", {
          revision: 0,
          selection: { providerId, model: "team/custom-model" },
        })
      ).status,
    ).toBe(200);
    const response = await request(path, "PUT", {
      revision: 1,
      selection: { providerId, model: "gpt-4.1-mini" },
    });
    expect(response.status).toBe(200);
    expect((await store.read(w.id)).chatModel?.selection.model).toBe(
      "gpt-4.1-mini",
    );
    const resolved = await setup.models.chat(await store.read(w.id));
    expect(resolved?.options.providerContext).toBe(true);
    expect((await store.read(sibling.id)).chatModel).toBeUndefined();
    expect(
      (
        await request(path, "PUT", {
          revision: 0,
          selection: { providerId, model: "gpt-4.1-mini" },
        })
      ).status,
    ).toBe(409);
    await expect(
      setup.models.remove(
        admin,
        providerId,
        (await setup.models.catalog(admin)).version,
      ),
    ).rejects.toThrow("model_provider_in_use");
  });
  test("chat execution resolves the chosen model and provider key rather than the deployment default", async () => {
    const d = await store.deployment();
    d.active = true;
    d.model = "gpt-4.1";
    d.credentials.model = encrypt(key, "model", "legacy-secret");
    await store.saveDeployment(store.pool, d);
    const run = await store.change(w.id, (current) =>
      createRun(current, "101", "Answer this", "101", 0, d.model),
    );
    expect(run).toBeTruthy();
    let selected: { model: string; url: string; key: string } | undefined;
    const executor = new Executor(store, setup, {
      async run(input) {
        await input.guard();
        selected = {
          model: input.model.id,
          url: input.model.baseUrl,
          key: input.apiKey,
        };
        return {
          text: "Fixture answer.",
          transcript: [],
          status: "succeeded",
          turns: 1,
          tools: 0,
        };
      },
    });
    if (!run) throw Error("run fixture missing");
    await executor.execute(w.id, run.id);
    expect(selected).toEqual({
      model: "gpt-4.1-mini",
      url: "https://models.example.test/v1",
      key: "fixture-provider-secret",
    });
    expect(
      (await store.read(w.id)).runs.find((r) => r.id === run.id)?.modelProvider
        ?.id,
    ).toBe(providerId);
  });
  test("currency prices persist per workspace and execution pins the rate with USD costs", async () => {
    const path = `/api/admin/workspaces/${sibling.id}/models`;
    const modelPricing = {
      currency: "CNY" as const,
      usdRate: 0.14,
      input: 10,
      output: 30,
    };
    expect(
      (
        await request(path, "PUT", {
          revision: 0,
          selection: {
            providerId,
            model: "team/custom-model",
            modelPricing: { currency: "CNY", input: 10 },
          },
        })
      ).status,
    ).toBe(400);
    expect((await store.read(sibling.id)).chatModel).toBeUndefined();
    expect(
      (
        await request(path, "PUT", {
          revision: 0,
          selection: { providerId, model: "team/custom-model", modelPricing },
        })
      ).status,
    ).toBe(200);
    expect((await request(path)).status).toBe(200);
    expect(
      (await store.read(sibling.id)).chatModel?.selection.modelPricing,
    ).toEqual(modelPricing);
    expect(
      (await store.read(w.id)).chatModel?.selection.modelPricing,
    ).toBeUndefined();
    const run = await store.change(sibling.id, (current) =>
      createRun(current, "101", "Currency fixture", "101", 0, "gpt-4.1"),
    );
    if (!run) throw Error("run fixture missing");
    const executor = new Executor(store, setup, {
      async run(input) {
        await input.guard();
        expect(input.model.cost.input).toBeCloseTo(1.4);
        expect(input.model.cost.output).toBeCloseTo(4.2);
        return {
          text: "Currency fixture answer.",
          transcript: [],
          status: "succeeded",
          turns: 1,
          tools: 0,
        };
      },
    });
    await executor.execute(sibling.id, run.id);
    expect(
      (await store.read(sibling.id)).runs.find((r) => r.id === run.id)
        ?.modelOptions?.modelPricing,
    ).toEqual(modelPricing);
    expect(
      (
        await request(path, "PUT", {
          revision: 1,
          selection: {
            providerId,
            model: "team/custom-model",
            modelPricing: { ...modelPricing, usdRate: 0.2 },
          },
        })
      ).status,
    ).toBe(200);
    expect(
      (await store.read(sibling.id)).runs.find((r) => r.id === run.id)
        ?.modelOptions?.modelPricing,
    ).toEqual(modelPricing);
  });
  test("Codex and review resolve different models from one provider, without putting its key in runner metadata", async () => {
    const current = await store.read(w.id);
    const first = await setup.models.runner(current, {
      providerId,
      model: "gpt-4.1-mini",
    });
    const second = await setup.models.runner(current, {
      providerId,
      model: "team/custom-model",
      thinkingLevel: "high",
    });
    expect(first.modelProvider?.id).toBe(second.modelProvider?.id);
    expect(first.modelProvider?.model).not.toBe(second.modelProvider?.model);
    expect(first.providerApiKey).toBe("fixture-provider-secret");
    expect(JSON.stringify(first.modelProvider)).not.toContain(
      "fixture-provider-secret",
    );
    await expect(
      setup.models.modelKey(admin.id, providerId, 999),
    ).rejects.toThrow("model_provider_changed");
    await expect(
      setup.models.modelKey(another.id, providerId, 1),
    ).rejects.toThrow("model_provider_changed");
  });
  test("refreshing credentials updates future selections and old provider versions cannot retrieve the new key", async () => {
    const old = (await setup.models.catalog(admin)).providers[0];
    if (!old) throw Error("provider missing");
    const result = await setup.models.save(admin, {
      version: (await setup.models.catalog(admin)).version,
      id: providerId,
      name: "Team API",
      baseUrl: old.baseUrl,
      apiKey: "rotated-fixture-secret",
    });
    expect(result.providers[0]?.version).toBe(2);
    await expect(
      setup.models.modelKey(admin.id, providerId, old.version),
    ).rejects.toThrow("model_provider_changed");
    expect(await setup.models.modelKey(admin.id, providerId, 2)).toBe(
      "rotated-fixture-secret",
    );
  });
  test("API metadata persists, remains operator-scoped and is pinned with effective prices for chat execution", async () => {
    let inputPrice = "0.0000003";
    const metadataSetup = new SetupService(
      store,
      key,
      origin,
      undefined,
      "webhook",
      async () =>
        Response.json({
          data: [
            {
              id: "deepseek/fixture",
              context_length: 131072,
              top_provider: { max_completion_tokens: 8192 },
              pricing: {
                prompt: inputPrice,
                completion: "0.0000012",
                input_cache_read: "0.000000006",
              },
            },
          ],
        }),
    );
    const catalog = await metadataSetup.models.save(admin, {
      version: (await metadataSetup.models.catalog(admin)).version,
      name: "Metadata API",
      type: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "fixture-metadata-secret",
    });
    const provider = catalog.providers.find((p) => p.name === "Metadata API");
    if (!provider) throw Error("metadata provider missing");
    expect(provider.type).toBe("openrouter");
    expect(provider.modelMetadata?.[0]).toMatchObject({
      contextWindow: 131072,
      pricing: { input: 0.3, cacheRead: 0.006, output: 1.2 },
    });
    expect(JSON.stringify(catalog)).not.toContain("fixture-metadata-secret");
    expect((await metadataSetup.models.catalog(another)).providers).toEqual([]);
    const current = await store.read(sibling.id);
    const response = await request(
      `/api/admin/workspaces/${sibling.id}/models`,
      "PUT",
      {
        revision: current.chatModel?.revision ?? 0,
        selection: {
          providerId: provider.id,
          model: "deepseek/fixture",
          modelLimits: { maxOutputTokens: 5000 },
        },
      },
    );
    expect(response.status).toBe(200);
    const run = await store.change(sibling.id, (w) =>
      createRun(w, "101", "Metadata fixture", "101", 0, "gpt-4.1"),
    );
    await expect(
      metadataSetup.models.selected(await store.read(sibling.id), {
        providerId: provider.id,
        model: "deepseek/fixture",
        modelPriceTier: "off_peak",
      }),
    ).rejects.toThrow("model_price_tier_unavailable");
    if (!run) throw Error("metadata run missing");
    await new Executor(store, metadataSetup, {
      async run(input) {
        await input.guard();
        expect(input.model.contextWindow).toBe(131072);
        expect(input.model.maxTokens).toBe(5000);
        expect(input.model.providerContext).toBe(true);
        expect(input.model.cost.cacheRead).toBe(0.006);
        expect(input.model.cost.input).toBe(0.3);
        return {
          text: "Metadata answer.",
          transcript: [],
          status: "succeeded",
          turns: 1,
          tools: 0,
        };
      },
    }).execute(sibling.id, run.id);
    inputPrice = "0.0000009";
    await metadataSetup.models.save(admin, {
      version: (await metadataSetup.models.catalog(admin)).version,
      id: provider.id,
      name: provider.name,
      baseUrl: provider.baseUrl,
    });
    const pinned = (await store.read(sibling.id)).runs.find(
      (r) => r.id === run.id,
    )?.modelOptions;
    expect(pinned?.modelMetadata?.pricing?.input).toBe(0.3);
    expect(
      (await metadataSetup.models.chat(await store.read(sibling.id)))?.options
        .modelMetadata?.pricing?.input,
    ).toBe(0.9);
    expect(
      (
        await request(`/api/admin/workspaces/${sibling.id}/models`, "PUT", {
          revision: (await store.read(sibling.id)).chatModel?.revision,
          selection: {
            providerId: provider.id,
            model: "deepseek/fixture",
            modelMetadata: provider.modelMetadata?.[0],
          },
        })
      ).status,
    ).toBe(400);
  });
  async function refreshFixture() {
    let respond: ModelTransport = async () =>
      Response.json({
        data: [{ id: "refresh/original", context_length: 8192 }],
      });
    const calls: { url: string; authorization: string | null }[] = [];
    const refreshSetup = new SetupService(
      store,
      key,
      origin,
      undefined,
      "webhook",
      async (url, init) => {
        calls.push({
          url,
          authorization: new Headers(init?.headers).get("authorization"),
        });
        return respond(url, init);
      },
    );
    const catalog = await refreshSetup.models.save(admin, {
      version: (await refreshSetup.models.catalog(admin)).version,
      name: `Refresh ${randomUUID()}`,
      baseUrl: "https://refresh.example.test/v1",
      type: "newapi",
      pricingGroup: "vip",
      apiKey: "refresh-fixture-secret",
    });
    const provider = catalog.providers.at(-1);
    if (!provider) throw new Error("Missing refresh fixture provider");
    const refreshApp = createApp(
      store,
      refreshSetup,
      origin,
      undefined,
      undefined,
      key,
    );
    const send = (version: number, headers = {}, extra = {}) =>
      refreshApp.request(`${endpoint}/${provider.id}/refresh`, {
        method: "POST",
        headers: {
          cookie: `telo_session=${auth.raw}`,
          origin,
          "x-csrf-token": auth.csrf,
          "content-type": "application/json",
          ...headers,
        },
        body: JSON.stringify({ version, ...extra }),
      });
    return {
      provider,
      catalog,
      calls,
      send,
      service: refreshSetup.models,
      respondWith(transport: ModelTransport) {
        respond = transport;
      },
    };
  }

  test("refresh persists models and metadata with saved credentials without changing selections", async () => {
    const fixture = await refreshFixture();
    await setup.models.saveChat(admin, w.id, {
      revision: (await store.read(w.id)).chatModel?.revision ?? 0,
      selection: { providerId: fixture.provider.id, model: "refresh/original" },
    });
    const savedWorkspace = await store.read(w.id);
    const savedProvider = (await store.deployment()).modelProviders?.find(
      (provider) => provider.id === fixture.provider.id,
    );
    expect(fixture.provider.metadataWarning).toBe("newapi_pricing_unavailable");
    fixture.respondWith(async (url) =>
      Response.json(
        url.endsWith("/api/pricing")
          ? {
              success: true,
              group_ratio: { vip: 0.5 },
              data: [
                {
                  model_name: "refresh/new",
                  quota_type: 0,
                  model_ratio: 0.2,
                  completion_ratio: 1.5,
                  enable_group: ["vip"],
                },
              ],
            }
          : { data: [{ id: "refresh/new", context_length: 65536 }] },
      ),
    );
    const response = await fixture.send(fixture.catalog.version);
    expect(response.status).toBe(200);
    const result = (await response.json()) as ProviderCatalog;
    const refreshed = result.providers.find(
      (provider) => provider.id === fixture.provider.id,
    );
    expect(result.version).toBe(fixture.catalog.version + 1);
    expect(refreshed).toMatchObject({
      id: fixture.provider.id,
      name: fixture.provider.name,
      baseUrl: fixture.provider.baseUrl,
      type: fixture.provider.type,
      pricingGroup: "vip",
      apiKeyConfigured: true,
      version: fixture.provider.version + 1,
      models: ["refresh/new"],
      fetchedAt: expect.any(String),
      modelMetadata: [
        expect.objectContaining({
          id: "refresh/new",
          contextWindow: 65536,
          pricing: expect.objectContaining({ input: 0.2 }),
        }),
      ],
    });
    expect(refreshed?.metadataWarning).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain("refresh-fixture-secret");
    const stored = (await store.deployment()).modelProviders?.find(
      (provider) => provider.id === fixture.provider.id,
    );
    expect(stored?.credential).toBe(savedProvider?.credential);
    expect(fixture.calls.slice(-2)).toEqual([
      {
        url: "https://refresh.example.test/v1/models",
        authorization: "Bearer refresh-fixture-secret",
      },
      { url: "https://refresh.example.test/api/pricing", authorization: null },
    ]);
    expect((await store.read(w.id)).chatModel).toEqual(
      savedWorkspace.chatModel,
    );
    expect(
      (await store.read(sibling.id)).chatModel?.selection?.providerId,
    ).not.toBe(fixture.provider.id);
    const audit = await store.pool.query(
      "SELECT action FROM operator_audit WHERE target=$1 AND action='model_provider.refreshed'",
      [fixture.provider.id],
    );
    expect(audit.rows).toHaveLength(1);
    expect((await fixture.send(fixture.catalog.version)).status).toBe(409);
    expect((await fixture.service.catalog(admin)).version).toBe(result.version);
  });

  test("refresh enforces authentication, CSRF, ownership and strict input before upstream calls", async () => {
    const fixture = await refreshFixture();
    const count = fixture.calls.length;
    expect(
      (await fixture.send(fixture.catalog.version, { cookie: "" })).status,
    ).toBe(401);
    expect(
      (
        await fixture.send(fixture.catalog.version, {
          cookie: `telo_session=${member.raw}`,
          "x-csrf-token": member.csrf,
        })
      ).status,
    ).toBe(403);
    expect(
      (await fixture.send(fixture.catalog.version, { "x-csrf-token": "wrong" }))
        .status,
    ).toBe(403);
    expect(
      (
        await fixture.send(
          fixture.catalog.version,
          {},
          { baseUrl: "https://other.example.test/v1" },
        )
      ).status,
    ).toBe(400);
    await expect(
      fixture.service.refresh(
        another,
        fixture.provider.id,
        fixture.catalog.version,
      ),
    ).rejects.toThrow("model_provider_not_found");
    await expect(
      fixture.service.refresh(admin, randomUUID(), fixture.catalog.version),
    ).rejects.toThrow("model_provider_not_found");
    expect((await fixture.send(fixture.catalog.version - 1)).status).toBe(409);
    expect(fixture.calls).toHaveLength(count);
  });

  test("failed refreshes preserve the catalog and sanitize upstream failures", async () => {
    const fixture = await refreshFixture();
    const before = await store.deployment();
    for (const response of [
      () => Response.json({ error: "private upstream body" }, { status: 401 }),
      () => new Response("private upstream body", { status: 503 }),
      () => new Response("private upstream body"),
      () => {
        throw new Error("private upstream exception");
      },
    ]) {
      fixture.respondWith(async () => response());
      const result = await fixture.send(fixture.catalog.version);
      expect([400, 502]).toContain(result.status);
      expect(await result.text()).not.toContain("private upstream");
      expect(await store.deployment()).toEqual(before);
    }
    fixture.respondWith(async () =>
      Response.json({ data: [{ id: "refresh/recovered" }] }),
    );
    expect((await fixture.send(fixture.catalog.version)).status).toBe(200);
  });

  test("a concurrent settings change during discovery cannot be overwritten by refresh", async () => {
    const fixture = await refreshFixture();
    fixture.respondWith(async () => {
      await store.pool.query(
        "UPDATE deployment SET data=jsonb_set(data, '{version}', to_jsonb((data->>'version')::int + 1)) WHERE id=true",
      );
      return Response.json({ data: [{ id: "refresh/stale" }] });
    });
    const before = await store.deployment();
    expect((await fixture.send(fixture.catalog.version)).status).toBe(409);
    expect((await store.deployment()).modelProviders).toEqual(
      before.modelProviders,
    );
    const audit = await store.pool.query(
      "SELECT action FROM operator_audit WHERE target=$1 AND action='model_provider.refreshed'",
      [fixture.provider.id],
    );
    expect(audit.rows).toHaveLength(0);
  });
});
