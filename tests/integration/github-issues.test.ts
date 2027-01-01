import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { ExtensionCatalog } from "../../src/agent/extensions.ts";
import { type AgentInput, selectedModel } from "../../src/agent/runtime.ts";
import { migrate } from "../../src/db/migrate.ts";
import { database } from "../../src/db/pool.ts";
import { Store } from "../../src/db/repositories.ts";
import {
  type Approval,
  requireThat,
  type Workspace,
} from "../../src/domain.ts";
import { GitHubApp } from "../../src/github/app.ts";
import { githubExtension } from "../../src/github/extension.ts";
import { GitHubIssues, issueApproval } from "../../src/github/issues.ts";
import { GitHubApps } from "../../src/github/registry.ts";
import { DeliveryWorker } from "../../src/jobs/delivery.ts";
import { sweep } from "../../src/privacy/service.ts";
import { encrypt } from "../../src/setup/credentials.ts";
import { SetupService } from "../../src/setup/service.ts";
import { updateSchema } from "../../src/telegram/router.ts";
import { Ingress } from "../../src/telegram/webhook.ts";
import { decide } from "../../src/workflows/service.ts";
import { saveGroupRepository } from "../../src/workspaces/group-repository.ts";
import { createRun } from "../../src/workspaces/service.ts";
import { workspace } from "../fixtures.ts";
import { githubFixtureConfig, githubTransport } from "../github-fixture.ts";

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("GitHub issue approval and delivery", () => {
  const root = database(url ?? "postgres://unused@localhost/unused");
  const name = `telo_issues_${randomUUID().replaceAll("-", "")}`;
  let store: Store;
  beforeAll(async () => {
    await root.query(`CREATE DATABASE ${name}`);
    const parsed = new URL(url ?? "");
    parsed.pathname = `/${name}`;
    store = new Store(database(parsed.toString()));
    await migrate(store.pool);
    await store.pool.query(
      "INSERT INTO admins(id,username,password_hash,operator) VALUES($1,'issues','unused',true)",
      [operatorId],
    );
    await store.pool.query(
      "UPDATE deployment SET data=jsonb_set(data,'{active}','true')",
    );
  });
  afterAll(async () => {
    await store?.pool.end();
    await root.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await root.end();
  });
  const operatorId = randomUUID();
  const args = {
    repositoryId: 7001,
    title: "Fix recap",
    body: "Steps to reproduce\nExpected output",
    revision: 1,
  };
  async function fixture(bound = false) {
    const w = workspace();
    w.operatorId = operatorId;
    w.github = {
      revision: 1,
      installationId: 501,
      repositories: [
        { id: 7001, full_name: "example/workspace", private: false },
      ],
    };
    if (bound) {
      w.github.repositories.push(
        { id: 7002, full_name: "example/other", private: false },
        { id: 7003, full_name: "example/private", private: true },
        { id: 7004, full_name: "example/outside", private: false },
      );
      w.autonomy = {
        revision: 1,
        defaultMode: "full_auto",
        repositoryOverrides: {},
      };
      saveGroupRepository(w, "-100100", "303", "999", 0, [7001, 7002]);
    }
    const run = createRun(
      w,
      "101",
      bound ? "File an issue for example/other" : "File an issue",
      "-100100",
      3,
      "gpt-4.1-mini",
      { botId: "999" },
    );
    run.status = "running";
    run.fence = 1;
    await store.pool.query(
      "INSERT INTO workspaces(id,operator_id,data) VALUES($1,$2,$3)",
      [w.id, operatorId, JSON.stringify(w)],
    );
    return { w, run };
  }
  async function proposal(w: Workspace, runId: string) {
    return store.change(w.id, (current) => {
      const a = issueApproval(current, "101", args);
      a.runId = runId;
      return structuredClone(a);
    });
  }
  function provider(
    response: () => Promise<Response> = async () =>
      Response.json({ number: 42 }, { status: 201 }),
    onToken?: () => Promise<void>,
  ) {
    const requests: { url: string; init: RequestInit }[] = [];
    const fallback = githubTransport();
    const transport = (async (
      input: RequestInfo | URL,
      init: RequestInit = {},
    ) => {
      const url = String(input);
      requests.push({ url, init });
      if (url.endsWith("/issues")) return response();
      if (url.endsWith("/access_tokens")) await onToken?.();
      return fallback(input, init);
    }) as typeof fetch;
    const app = new GitHubApp(githubFixtureConfig, transport);
    return {
      requests,
      service: new GitHubIssues(
        store,
        new GitHubApps(store, "ab".repeat(32), app),
      ),
    };
  }
  const readApproval = async (id: string, a: Approval) =>
    (await store.read(id)).approvals.find((item) => item.id === a.id);

  test("group lookup and automatic issues stay within the allowed list and the current human target", async () => {
    const { w, run } = await fixture(true);
    const input = agentInput(w, run.id);
    requireThat(w.github, "missing fixture connection");
    const catalog = ExtensionCatalog.fromSnapshot(
      [],
      [githubExtension(store, w.id, w.github)],
    );
    const host = await catalog.open(input);
    try {
      const tool = host?.tools.find((t) => t.name === "propose_github_issue");
      requireThat(tool, "missing tool");
      const find = host?.tools.find(
        (t) => t.name === "find_connected_repository",
      );
      requireThat(find, "missing lookup");
      const results = JSON.stringify(
        await find.execute("lookup", { query: "example" }, input.signal),
      );
      expect(results).toContain("example/workspace");
      expect(results).toContain("example/other");
      expect(results).not.toContain("example/private");
      expect(results).not.toContain("example/outside");
      for (const repositoryId of [7001, 7003, 7004]) {
        await expect(
          tool.execute(
            `blocked-${repositoryId}`,
            { repositoryId, title: "title", body: "body" },
            input.signal,
          ),
        ).rejects.toThrow("group_repository_target_mismatch");
      }
      expect((await store.read(w.id)).approvals).toHaveLength(0);
      await tool.execute(
        "allowed",
        { repositoryId: 7002, title: "title", body: "body" },
        input.signal,
      );
      expect((await store.read(w.id)).approvals[0]?.decision).toBe("approved");
      await store.change(w.id, (current) => {
        saveGroupRepository(current, "-100100", "101", "999", 1, 7001);
      });
      const { service, requests } = provider();
      const id = (await store.read(w.id)).approvals[0]?.id;
      requireThat(id, "missing approval");
      await service.send(w.id, id);
      expect(requests).toHaveLength(0);
    } finally {
      await host?.close();
    }
  });
  function agentInput(w: Workspace, runId: string): AgentInput {
    return {
      workspaceId: w.id,
      actor: "101",
      runId,
      model: selectedModel("gpt-4.1-mini"),
      apiKey: "fake",
      system: "",
      prompt: "",
      transcript: [],
      tools: [],
      maxTurns: 2,
      maxTools: 3,
      signal: new AbortController().signal,
      guard: async () => {},
      reserve: async () => "attempt",
      checkpoint: async () => {},
    };
  }
  test("real Pi factory creates a complete review once; connected repository and actor guards apply", async () => {
    const { w, run } = await fixture();
    const input = agentInput(w, run.id);
    requireThat(w.github, "missing fixture connection");
    const catalog = ExtensionCatalog.fromSnapshot(
      [],
      [githubExtension(store, w.id, w.github)],
    );
    const host = await catalog.open(input);
    try {
      const tool = host?.tools.find((t) => t.name === "propose_github_issue");
      requireThat(tool, "missing tool");
      const find = host?.tools.find(
        (t) => t.name === "find_connected_repository",
      );
      requireThat(find, "missing repository lookup");
      expect(
        JSON.stringify(
          await find.execute("lookup", { query: "workspace" }, input.signal),
        ),
      ).toContain("example/workspace");
      expect(tool.description).toContain("find_connected_repository");
      const payload = {
        repositoryId: args.repositoryId,
        title: args.title,
        body: args.body,
      };
      await tool.execute("call1", payload, input.signal);
      await tool.execute("call1", payload, input.signal);
      const current = await store.read(w.id);
      expect(current.approvals).toHaveLength(1);
      expect(current.approvals[0]?.decision).toBeUndefined();
      expect(current.deliveries).toHaveLength(1);
      expect(current.deliveries[0]?.text).toContain(args.body);
      expect(current.deliveries[0]?.text).toContain("example/workspace");
      expect(current.deliveries[0]?.buttons?.[0]).toHaveLength(2);
      await store.change(w.id, (current) => {
        requireThat(current.github, "missing fixture connection");
        current.github.revision++;
      });
      await expect(
        tool.execute("call2", payload, input.signal),
      ).rejects.toThrow();
      await expect(
        find.execute("lookup2", { query: "workspace" }, input.signal),
      ).rejects.toThrow();
    } finally {
      await host?.close();
    }
  });

  test("approval is required, bound to the actor, exact contents, repository, and expiry", async () => {
    const { w, run } = await fixture();
    const a = await proposal(w, run.id);
    const { service, requests } = provider();
    await service.send(w.id, a.id);
    expect(requests).toHaveLength(0);
    await expect(
      store.change(w.id, (w) => decide(w, "202", a.id, true)),
    ).rejects.toThrow("approval_denied");
    await expect(
      store.change(w.id, (w) => {
        (w.approvals[0]?.payload as { title: string }).title = "changed";
        decide(w, "101", a.id, true);
      }),
    ).rejects.toThrow("approval_changed");
    await expect(
      store.change(w.id, (w) => {
        requireThat(w.github, "missing fixture connection");
        w.github.revision++;
        decide(w, "101", a.id, true);
      }),
    ).rejects.toThrow("version_conflict");
    await expect(
      store.change(w.id, (w) => {
        requireThat(w.approvals[0], "missing fixture approval");
        w.approvals[0].expiresAt = new Date(0).toISOString();
        decide(w, "101", a.id, true);
      }),
    ).rejects.toThrow("approval_expired");
    await expect(
      store.change(w.id, (w) =>
        issueApproval(w, "101", { ...args, repositoryId: 7002 }),
      ),
    ).rejects.toThrow("github_repository_not_connected");
    await store.change(w.id, (w) => decide(w, "101", a.id, false));
    await service.send(w.id, a.id);
    expect(requests).toHaveLength(0);
  });

  test("concurrent workers submit once with Issues-only token and return the issue link", async () => {
    const { w, run } = await fixture();
    const a = await proposal(w, run.id);
    await store.change(w.id, (w) => decide(w, "101", a.id, true));
    const { service, requests } = provider();
    await Promise.all([service.send(w.id, a.id), service.send(w.id, a.id)]);
    await service.send(w.id, a.id);
    const post = requests.filter((r) => r.url.endsWith("/issues"));
    expect(post).toHaveLength(1);
    expect(JSON.parse(String(post[0]?.init.body))).toEqual({
      title: args.title,
      body: args.body,
    });
    expect(post[0]?.init.redirect).toBe("error");
    for (const token of requests.filter((r) =>
      r.url.endsWith("/access_tokens"),
    ))
      expect(JSON.parse(String(token.init.body))).toEqual({
        repository_ids: [7001],
        permissions: { issues: "write" },
      });
    const saved = await store.read(w.id);
    expect(saved.approvals[0]?.issue).toMatchObject({
      state: "created",
      number: 42,
      url: "https://github.com/example/workspace/issues/42",
    });
    expect(saved.deliveries[0]?.text).toContain(
      "https://github.com/example/workspace/issues/42",
    );
    expect(saved.deliveries[0]?.topicId).toBe(3);
    expect(JSON.stringify(saved)).not.toContain("ghs_fixture");
  });

  test("another tenant's approval cannot be sent; revocation during token minting prevents POST", async () => {
    const { w, run } = await fixture();
    const a = await proposal(w, run.id);
    await store.change(w.id, (w) => decide(w, "101", a.id, true));
    const other = await fixture();
    const { service, requests } = provider(undefined, async () => {
      await store.change(w.id, (w) => {
        w.github = { revision: 2, repositories: [] };
      });
    });
    await service.send(other.w.id, a.id);
    expect(requests).toHaveLength(0);
    await service.send(w.id, a.id);
    expect(requests.filter((r) => r.url.endsWith("/issues"))).toHaveLength(0);
    expect((await readApproval(w.id, a))?.issue?.state).toBe("failed");
  });

  test("access revocation, cancellation and deployment pause prevent submission", async () => {
    for (const revoke of [
      (w: Workspace) => {
        requireThat(w.members[0], "missing fixture member");
        w.members[0].active = false;
      },
      (w: Workspace) => {
        requireThat(w.runs[0], "missing fixture run");
        w.runs[0].cancelled = true;
      },
      (w: Workspace) => {
        w.settings.paused = true;
      },
    ]) {
      const { w, run } = await fixture();
      const a = await proposal(w, run.id);
      await store.change(w.id, (w) => {
        decide(w, "101", a.id, true);
        revoke(w);
      });
      const { service, requests } = provider();
      await service.send(w.id, a.id);
      expect(requests).toHaveLength(0);
      expect((await readApproval(w.id, a))?.issue?.state).toBe("failed");
    }
    const { w, run } = await fixture();
    const a = await proposal(w, run.id);
    await store.change(w.id, (w) => decide(w, "101", a.id, true));
    const { service, requests } = provider(undefined, async () => {
      await store.pool.query(
        "UPDATE deployment SET data=jsonb_set(data,'{paused}','true')",
      );
    });
    try {
      await service.send(w.id, a.id);
      expect(requests.filter((r) => r.url.endsWith("/issues"))).toHaveLength(0);
    } finally {
      await store.pool.query(
        "UPDATE deployment SET data=jsonb_set(data,'{paused}','false')",
      );
    }
  });

  test("ambiguous sends and interrupted reservations are never replayed, including after restart", async () => {
    const { w, run } = await fixture();
    const a = await proposal(w, run.id);
    await store.change(w.id, (w) => decide(w, "101", a.id, true));
    const { service, requests } = provider(async () => {
      throw new Error("private response text");
    });
    await service.send(w.id, a.id);
    await service.send(w.id, a.id);
    expect(requests.filter((r) => r.url.endsWith("/issues"))).toHaveLength(1);
    expect((await readApproval(w.id, a))?.issue).toMatchObject({
      state: "unknown",
      error: "github_issue_outcome_unknown",
    });
    expect(JSON.stringify(await store.read(w.id))).not.toContain(
      "private response text",
    );
    const next = await proposal(w, run.id);
    await store.change(w.id, (w) => {
      decide(w, "101", next.id, true);
      const pending = w.approvals.find((item) => item.id === next.id);
      requireThat(pending, "missing fixture approval");
      pending.issue = {
        state: "sending",
        startedAt: new Date(Date.now() - 120000).toISOString(),
      };
    });
    const restarted = provider();
    await restarted.service.send(w.id, next.id);
    expect(restarted.requests).toHaveLength(0);
    expect((await readApproval(w.id, next))?.issue?.state).toBe("unknown");
  });

  test("GitHub rejection, disabled issues, and server errors have safe durable outcomes", async () => {
    for (const [status, state] of [
      [403, "failed"],
      [410, "failed"],
      [422, "failed"],
      [503, "unknown"],
    ] as const) {
      const { w, run } = await fixture();
      const a = await proposal(w, run.id);
      await store.change(w.id, (w) => decide(w, "101", a.id, true));
      const { service, requests } = provider(async () =>
        Response.json({ message: "private upstream error" }, { status }),
      );
      await service.send(w.id, a.id);
      await service.send(w.id, a.id);
      expect((await readApproval(w.id, a))?.issue?.state).toBe(state);
      expect(requests.filter((r) => r.url.endsWith("/issues"))).toHaveLength(1);
      expect(JSON.stringify(await store.read(w.id))).not.toContain(
        "private upstream error",
      );
    }
  });

  test("workspace deletion purges issue drafts, results and delivery content", async () => {
    const { w, run } = await fixture();
    await proposal(w, run.id);
    await store.change(w.id, (w) => {
      w.deletion = {
        requestedAt: new Date().toISOString(),
        providerState: "none",
      };
      sweep(w);
    });
    expect((await store.read(w.id)).approvals).toHaveLength(0);
  });
  let sequence = 20000;
  async function feedback(ids = [7001, 7002]) {
    const { w } = await fixture(true);
    await store.change(w.id, (current) => {
      saveGroupRepository(current, "-100100", "303", "999", 1, ids);
    });
    await store.pool.query(
      "INSERT INTO chat_bindings(chat_id, workspace_id) VALUES('-100100',$1) ON CONFLICT(chat_id) DO UPDATE SET workspace_id=excluded.workspace_id",
      [w.id],
    );
    const key = "ab".repeat(32);
    const deployment = await store.deployment();
    await store.pool.query("UPDATE deployment SET data=$1", [
      JSON.stringify({
        ...deployment,
        active: true,
        paused: false,
        bot: { id: "999", username: "fixture_bot", visibleAll: false },
        credentials: { bot: encrypt(key, "bot", "fixture-token") },
      }),
    ]);
    const state = {
      membership: "member",
      lookups: 0,
      sent: [] as Record<string, unknown>[],
    };
    const setup = new SetupService(store, key, "http://localhost:3000", () => ({
      async call<T>(method: string, params: Record<string, unknown> = {}) {
        if (method === "getChatMember") {
          state.lookups++;
          if (state.membership === "error")
            throw Error("fixture private failure");
          return {
            status: state.membership,
            user: { id: params.user_id, is_bot: false },
          } as T;
        }
        if (method === "sendMessage") state.sent.push(params);
        return {
          message_id: ++sequence,
          message_thread_id: params.message_thread_id,
        } as T;
      },
    }));
    const ingress = new Ingress(store, setup);
    const delivery = new DeliveryWorker(store, setup);
    const read = () => store.read(w.id);
    const chat = { type: "supergroup", id: -100100 };
    function request(text: string, actor = 707, extra = {}) {
      return updateSchema.parse({
        update_id: ++sequence,
        message: {
          message_id: sequence,
          date: Math.floor(Date.now() / 1000),
          chat,
          from: { id: actor, is_bot: false },
          message_thread_id: 25,
          text,
          entities: [
            {
              type: text.startsWith("/") ? "bot_command" : "mention",
              offset: 0,
              length: text.split(" ")[0]?.length,
            },
          ],
          ...extra,
        },
      });
    }
    const ask = async (text: string, actor = 707) => {
      const event = request(text, actor);
      await ingress.accept(event);
      return (await read()).deliveries.find(
        (d) => d.replyTo === event.message?.message_id,
      );
    };
    async function draft(text: string) {
      const item = await ask(text);
      requireThat(item?.groupIssue?.kind === "review", "missing review");
      await delivery.send(w.id, item.id);
      const sent = (await read()).deliveries.find((d) => d.id === item.id);
      requireThat(sent?.state === "sent" && sent.remoteId, "review not sent");
      const tap = (
        actor = 707,
        topic = 25,
        action = 0,
        messageId = sent.remoteId,
      ) =>
        updateSchema.parse({
          update_id: ++sequence,
          callback_query: {
            id: String(sequence),
            from: { id: actor, is_bot: false },
            data: sent.buttons?.[0]?.[action]?.callback_data,
            message: {
              message_id: messageId,
              date: 1,
              chat,
              from: { id: 999, is_bot: true },
              message_thread_id: topic,
              text: sent.text,
            },
          },
        });
      return { item: sent, tap };
    }
    return {
      id: w.id,
      setup,
      delivery,
      read,
      ingress,
      state,
      request,
      ask,
      draft,
    };
  }
  test("nonmember group issue uses only the sender's confirmed content and posts once through the GitHub App", async () => {
    const { id, read, setup, ingress, draft, ask, state, delivery } =
      await feedback();
    const { item, tap } = await draft(
      "@fixture_bot 帮我在 example/other 提个 issue：登录超时\n点击提交后卡住",
    );
    expect(item.text).toContain("example/other");
    expect(item.groupIssue).toMatchObject({
      title: "登录超时",
      body: "点击提交后卡住",
    });
    expect(state.sent[0]).toMatchObject({
      chat_id: "-100100",
      message_thread_id: 25,
    });
    const before = await read();
    expect(before.approvals).toHaveLength(0);
    expect(before.members.some((m) => m.id === "707")).toBe(false);
    expect(before.runs.some((r) => r.actor === "707")).toBe(false);
    expect(before.messages.some((m) => m.author === "707")).toBe(false);
    expect(
      (
        await store.pool.query(
          "SELECT * FROM control_deliveries WHERE workspace_id=$1",
          [id],
        )
      ).rowCount,
    ).toBe(0);
    await ingress.accept(tap(303));
    await ingress.accept(tap(707, 26));
    await ingress.accept(tap(707, 25, 0, 7777));
    expect(state.lookups).toBe(0);
    state.membership = "error";
    await ingress.accept(tap());
    expect((await read()).approvals).toHaveLength(0);
    state.membership = "member";
    const confirm = tap();
    await Promise.all([ingress.accept(confirm), ingress.accept(confirm)]);
    await ingress.accept(tap());
    expect((await read()).approvals).toHaveLength(1);
    const { service, requests } = provider();
    await Promise.all([
      service.send(id, item.id, setup),
      service.send(id, item.id, setup),
    ]);
    const writes = requests.filter((r) => r.url.endsWith("/issues"));
    expect(writes).toHaveLength(1);
    expect(writes[0]?.url).toEndWith("/example/other/issues");
    expect(JSON.parse(String(writes[0]?.init.body))).toEqual({
      title: "登录超时",
      body: "点击提交后卡住",
    });
    const result = (await read()).deliveries.find(
      (d) => d.groupIssue?.kind === "result",
    );
    requireThat(result, "missing receipt");
    await delivery.send(id, result.id);
    expect(state.sent.at(-1)).toMatchObject({
      chat_id: "-100100",
      message_thread_id: 25,
    });
    expect(state.sent.at(-1)?.text).toContain(
      "https://github.com/example/other/issues/42",
    );
    expect(
      (
        await ask(
          "/issue@fixture_bot example/other 登录超时\n点击提交后卡住",
          708,
        )
      )?.groupIssue?.kind,
    ).toBe("notice");
    expect((await read()).members.some((m) => m.id === "707")).toBe(false);
  });
  test("group feedback to a private repository allows submission without exposing repository details", async () => {
    const { id, setup, ingress, draft, delivery, state, read } = await feedback(
      [7003],
    );
    const { item, tap } = await draft(
      "/issue@fixture_bot Login button is broken",
    );
    expect(item.text).not.toContain("example/private");
    await ingress.accept(tap());
    const { service, requests } = provider();
    await service.send(id, item.id, setup);
    expect(
      requests.some((r) => r.url.endsWith("/example/private/issues")),
    ).toBe(true);
    const result = (await read()).deliveries.find(
      (d) => d.groupIssue?.kind === "result",
    );
    requireThat(result, "missing receipt");
    await delivery.send(id, result.id);
    expect(state.sent).toHaveLength(2);
    expect(JSON.stringify(state.sent)).not.toContain("example/private");
    expect(result.text).not.toContain("/issues/");
  });
  test("guest requests cannot invoke member tools, target outsiders or turn forwarded and anonymous content into issues", async () => {
    const { read, ingress, ask, request } = await feedback();
    for (const text of [
      "@fixture_bot please read example/workspace",
      "@fixture_bot help",
      "/repos",
      "/grouprule on",
      "/ask fix it",
    ]) {
      expect(await ask(text)).toBeUndefined();
    }
    const text = "/issue@fixture_bot example/workspace Broken login";
    await ingress.accept(
      request(text, 707, {
        forward_origin: {
          type: "hidden_user",
          date: 1,
          sender_user_name: "Other",
        },
      }),
    );
    await ingress.accept(
      request(text, 707, { sender_chat: { type: "supergroup", id: -100100 } }),
    );
    await ingress.accept(
      request(text, 707, { from: { id: 707, is_bot: true } }),
    );
    for (const [index, target] of [
      "example/outside",
      "example/private",
      "example/workspace example/other",
      "",
    ].entries()) {
      expect(
        (await ask(`/issue@fixture_bot ${target} Login broken`, 710 + index))
          ?.groupIssue?.kind,
      ).toBe("notice");
    }
    const w = await read();
    expect(w.approvals).toHaveLength(0);
    expect(w.deliveries.some((d) => d.groupIssue?.kind === "review")).toBe(
      false,
    );
    expect(w.runs.some((r) => r.actor === "707")).toBe(false);
  });
  test("stale binding, cancellation, expiry and loss of Telegram membership cannot authorize guest writes", async () => {
    for (const reason of [
      "rebind",
      "departure",
      "expire",
      "cancel",
      "lost",
      "token-race",
    ]) {
      const { id, read, ingress, setup, state, draft } = await feedback();
      const { item, tap } = await draft("/issue example/workspace Bug");
      const rebind = async () => {
        await store.change(id, (w) => {
          saveGroupRepository(w, "-100100", "303", "999", 1, [7002]);
        });
      };
      if (reason === "rebind") await rebind();
      if (reason === "expire")
        await store.change(id, (w) => {
          const feedback = w.deliveries.find(
            (d) => d.id === item.id,
          )?.groupIssue;
          if (feedback?.kind === "review") feedback.expiresAt = Date.now() - 1;
        });
      if (reason === "cancel") await ingress.accept(tap(707, 25, 1));
      await ingress.accept(tap());
      if (reason === "departure")
        await ingress.accept(
          updateSchema.parse({
            update_id: ++sequence,
            chat_member: {
              chat: { type: "supergroup", id: -100100 },
              from: { id: 101, is_bot: false },
              date: 1,
              new_chat_member: {
                user: { id: 707, is_bot: false },
                status: "left",
              },
            },
          }),
        );
      if (reason === "lost") state.membership = "left";
      const { service, requests } = provider(
        undefined,
        reason === "token-race" ? rebind : undefined,
      );
      await service.send(id, item.id, setup);
      expect(requests.some((r) => r.url.endsWith("/issues"))).toBe(false);
      if (["rebind", "expire", "cancel"].includes(reason))
        expect((await read()).approvals).toHaveLength(0);
    }
  });
  test("group issue drafts suppress replays and enforce per-person and per-group throttles", async () => {
    const { request, ingress, read, ask } = await feedback([7001]);
    const event = request("/issue Repeated title");
    await ingress.accept(event);
    await ingress.accept(event);
    await ingress.accept({ ...event, update_id: ++sequence });
    for (let index = 0; index < 6; index++) await ask(`/issue New ${index}`);
    let w = await read();
    expect(
      w.deliveries.filter((d) => d.groupIssue?.kind === "review"),
    ).toHaveLength(1);
    expect(
      w.deliveries.filter((d) => d.groupIssue?.kind === "notice"),
    ).toHaveLength(1);
    for (let actor = 800; actor < 825; actor++)
      await ask(`/issue New ${actor}`, actor);
    w = await read();
    expect(
      w.deliveries.filter((d) => d.groupIssue?.kind === "review"),
    ).toHaveLength(20);
    expect(
      w.deliveries.filter((d) => d.groupIssue?.kind === "notice"),
    ).toHaveLength(5);
  });

  test("an issue review is not delivered after rebinding, and an unbound group never accepts guest issues", async () => {
    const { id, delivery, state, read, ask } = await feedback();
    const review = await ask(
      "@fixture_bot Please open an issue in example/other Missing icon",
    );
    requireThat(review?.groupIssue?.kind === "review", "no draft");
    expect(review.groupIssue.title).toBe("Missing icon");
    await store.change(id, (w) => {
      saveGroupRepository(w, "-100100", "303", "999", 1, []);
    });
    await delivery.send(id, review.id);
    expect(state.sent).toHaveLength(0);
    expect(
      (await read()).deliveries.find((d) => d.id === review.id)?.state,
    ).toBe("cancelled");
    expect(await ask("/issue example/other Missing icon")).toBeUndefined();
  });
  test("three cancelled drafts still count toward the reporter limit but do not block other group members", async () => {
    const { ingress, ask, draft } = await feedback([7001]);
    for (let i = 0; i < 3; i++) {
      const { tap } = await draft("@fixture_bot 提一个 issue：页面无法打开");
      await ingress.accept(tap(707, 25, 1));
    }
    expect((await ask("/issue More feedback"))?.groupIssue?.kind).toBe(
      "notice",
    );
    expect((await ask("/issue More feedback", 708))?.groupIssue?.kind).toBe(
      "review",
    );
  });
  test("duplicate reports by different senders are checked again at confirmation", async () => {
    const { ingress, ask, draft, delivery, id, read } = await feedback([7001]);
    const { tap } = await draft("/issue Login broke");
    const second = await ask("/issue LOGIN    BROKE", 708);
    requireThat(second?.groupIssue?.kind === "review", "no second review");
    await delivery.send(id, second.id);
    const sent = (await read()).deliveries.find((d) => d.id === second.id);
    const another = tap(708, 25, 0, sent?.remoteId);
    requireThat(another.callback_query, "missing callback");
    another.callback_query.data = second.buttons?.[0]?.[0]?.callback_data;
    await Promise.all([ingress.accept(tap()), ingress.accept(another)]);
    expect((await read()).approvals).toHaveLength(1);
  });
});
