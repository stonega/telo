import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../../src/app.ts";
import { migrate } from "../../src/db/migrate.ts";
import { database } from "../../src/db/pool.ts";
import { Store } from "../../src/db/repositories.ts";
import { type Admin, settingsSchema } from "../../src/domain.ts";
import { deliverAccessHelp } from "../../src/jobs/control.ts";
import { DeliveryWorker } from "../../src/jobs/delivery.ts";
import { taskReference } from "../../src/miniapp/auth.ts";
import { encrypt } from "../../src/setup/credentials.ts";
import { SetupService } from "../../src/setup/service.ts";
import {
  type Telegram,
  type TelegramCallOptions,
  TelegramError,
} from "../../src/telegram/client.ts";
import { TelegramPoller } from "../../src/telegram/polling.ts";
import { requestAccess } from "../../src/workspaces/access-requests.ts";
import { deliver, newWorkspace } from "../../src/workspaces/service.ts";
import { workspace } from "../fixtures.ts";
import { signedMiniAppData } from "../miniapp-fixture.ts";

const rootUrl = process.env.TEST_DATABASE_URL;
(rootUrl ? describe : describe.skip)(
  "Telegram polling (isolated PostgreSQL)",
  () => {
    const root = database(rootUrl ?? "postgres://unused@localhost/unused");
    const name = `telo_polling_${randomUUID().replaceAll("-", "")}`;
    const key = "ac".repeat(32);
    const admin: Admin = {
      id: randomUUID(),
      username: "operator",
      operator: true,
    };
    let store: Store;
    let setup: SetupService;
    let poller: TelegramPoller;
    let calls: { method: string; params: Record<string, unknown> }[];
    let webhook: string;
    let updates: (
      params: Record<string, unknown>,
      options?: TelegramCallOptions,
    ) => Promise<unknown>;
    const signal = () => new AbortController().signal;
    const telegram: Telegram = {
      async call<T>(
        method: string,
        params = {},
        options?: TelegramCallOptions,
      ) {
        calls.push({ method, params });
        return (
          method === "getWebhookInfo"
            ? { url: webhook }
            : method === "sendMessage"
              ? { message_id: 77 }
              : await updates(params, options)
        ) as T;
      },
    };
    beforeAll(async () => {
      await root.query(`CREATE DATABASE ${name}`);
      const url = new URL(rootUrl ?? "");
      url.pathname = `/${name}`;
      store = new Store(database(url.toString()));
      await migrate(store.pool);
      setup = new SetupService(
        store,
        key,
        "http://localhost:3000",
        () => telegram,
        "polling",
      );
    });
    beforeEach(async () => {
      await store.pool.query(
        "TRUNCATE telegram_polling, admins, workspaces, inbox, outbox, sessions, telegram_selections, chat_bindings, control_deliveries CASCADE",
      );
      await store.pool.query(
        "INSERT INTO admins(id,username,password_hash,operator) VALUES($1,'operator','unused',true)",
        [admin.id],
      );
      const d = await store.deployment();
      Object.assign(d, {
        active: false,
        webhookReady: false,
        bot: { id: "999", username: "test_bot", visibleAll: true },
        credentials: {
          bot: encrypt(key, "bot", "999:test-token"),
          model: encrypt(key, "model", "test-model-key"),
          webhook: encrypt(key, "webhook", "test-webhook-secret"),
        },
      });
      await store.saveDeployment(store.pool, d);
      calls = [];
      webhook = "";
      updates = async () => [];
      poller = new TelegramPoller(store, setup);
    });
    afterAll(async () => {
      await store?.pool.end();
      await root.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await root.end();
    });
    async function state() {
      return (
        await store.pool.query(
          "SELECT * FROM telegram_polling WHERE bot_id='999'",
        )
      ).rows[0];
    }
    async function seed(verified = true) {
      const w = verified
        ? workspace()
        : newWorkspace(
            admin.id,
            settingsSchema.parse({
              name: "Polling team",
              timezone: "Asia/Taipei",
            }),
          );
      w.operatorId = admin.id;
      await store.pool.query(
        "INSERT INTO workspaces(id,operator_id,data) VALUES($1,$2,$3)",
        [w.id, admin.id, JSON.stringify(w)],
      );
      return w;
    }
    function message(id: number, text: string, actor = 101) {
      return {
        update_id: id,
        message: {
          message_id: id,
          date: 1,
          chat: { id: actor, type: "private" },
          from: { id: actor, is_bot: false },
          text,
          entities: text.startsWith("/")
            ? [
                {
                  type: "bot_command",
                  offset: 0,
                  length: text.split(" ")[0]?.length,
                },
              ]
            : [],
        },
      };
    }
    function botFixture(mode: "webhook" | "polling") {
      const received: {
        bot: string;
        method: string;
        params: Record<string, unknown>;
      }[] = [];
      const urls = new Map<string, string>();
      const rejectedWebhooks = new Set<string>();
      const responses = new Map<string, unknown[]>();
      const service = new SetupService(
        store,
        key,
        "https://example.test",
        (token) => ({
          async call<T>(method: string, params: Record<string, unknown> = {}) {
            const bot = token.split(":")[0] ?? "";
            received.push({ bot, method, params });
            if (method === "getMe")
              return {
                id: Number(bot),
                is_bot: true,
                username: `fixture_${bot}_bot`,
              } as T;
            if (method === "getUpdates") return (responses.get(bot) ?? []) as T;
            if (method === "setWebhook") {
              if (rejectedWebhooks.has(bot))
                throw new TelegramError(
                  "telegram_destination_rejected",
                  "permanent",
                );
              urls.set(bot, String(params.url));
            }
            if (method === "getWebhookInfo")
              return { url: urls.get(bot) ?? "" } as T;
            if (method === "sendMessage") return { message_id: 88 } as T;
            return true as T;
          },
        }),
        mode,
      );
      return { service, received, urls, responses, rejectedWebhooks };
    }
    async function additional(service: SetupService, name: string) {
      return (
        await service.createWorkspace(
          admin,
          settingsSchema.parse({ name, timezone: "UTC" }),
        )
      ).id;
    }
    const credential = (bot: string, version = 1) => ({
      version,
      botToken: `${bot}:fixture-workspace-bot-local-use-only`,
    });
    test("a bot identity can be claimed by one workspace, including concurrent saves and rotations", async () => {
      const { service, received } = botFixture("webhook");
      await seed();
      const [a, b] = await Promise.all([
        additional(service, "First dedicated"),
        additional(service, "Second dedicated"),
      ]);
      await expect(
        service.saveWorkspaceBot(
          { ...admin, id: randomUUID() },
          a,
          credential("500"),
        ),
      ).rejects.toThrow("access_denied");
      expect(received).toHaveLength(0);
      await expect(
        service.saveWorkspaceBot(admin, a, credential("999")),
      ).rejects.toThrow("telegram_bot_already_assigned");
      const claims = await Promise.allSettled(
        [a, b].map((id) =>
          service.saveWorkspaceBot(admin, id, credential("500")),
        ),
      );
      expect(
        claims.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      expect(
        claims.find((result) => result.status === "rejected"),
      ).toMatchObject({ reason: { code: "telegram_bot_already_assigned" } });
      const winner = claims[0]?.status === "fulfilled" ? a : b;
      const loser = winner === a ? b : a;
      expect(
        (await store.deployment(undefined, { workspaceId: loser })).credentials
          .bot,
      ).toBeUndefined();
      await expect(
        service.saveWorkspaceBot(admin, winner, credential("501", 3)),
      ).rejects.toThrow("workspace_bot_identity_locked");
      await expect(
        service.saveWorkspaceBot(admin, winner, credential("500", 1)),
      ).rejects.toThrow("version_conflict");
      await service.saveWorkspaceBot(admin, winner, {
        version: 3,
        botToken: "500:rotated-fixture-token-for-local-use",
      });
      const progress = await service.progress(admin);
      expect(
        progress.workspaces.find((w) => w.id === winner)?.telegram,
      ).toMatchObject({ version: 5, bot: { id: "500" }, webhookReady: true });
      expect(
        received
          .filter((call) => call.method === "setWebhook")
          .map((call) => ({
            bot: call.bot,
            url: call.params.url,
            dropPending: call.params.drop_pending_updates,
          })),
      ).toEqual(
        Array.from({ length: 2 }, () => ({
          bot: "500",
          url: `https://example.test/telegram/webhook/${winner}`,
          dropPending: false,
        })),
      );
      expect(JSON.stringify(progress)).not.toContain("rotated-fixture");
      expect((await store.deployment()).bot?.id).toBe("999");
    });
    test("a rejected webhook keeps the saved credential and retries without affecting another bot", async () => {
      const { service, urls, received, rejectedWebhooks } =
        botFixture("webhook");
      await seed();
      const a = await additional(service, "Registered bot");
      const b = await additional(service, "Retry bot");
      await service.saveWorkspaceBot(admin, a, credential("501"));
      rejectedWebhooks.add("502");
      const result = await service.saveWorkspaceBot(
        admin,
        b,
        credential("502"),
      );
      expect(result.webhookRegistrationError).toBe(
        "telegram_destination_rejected",
      );
      expect(result.workspaces.find((w) => w.id === b)?.telegram).toMatchObject(
        {
          bot: { id: "502" },
          version: 2,
          webhookReady: false,
        },
      );
      expect(
        (await store.deployment(undefined, { workspaceId: b })).active,
      ).toBe(false);
      expect(JSON.stringify(result)).not.toContain(
        "fixture-workspace-bot-local-use-only",
      );
      rejectedWebhooks.delete("502");
      received.length = 0;
      await service.register(admin, b);
      expect(received.map(({ bot, method }) => [bot, method])).toEqual([
        ["502", "getWebhookInfo"],
        ["502", "setWebhook"],
        ["502", "getWebhookInfo"],
      ]);
      expect(urls.get("501")).toBe(
        `https://example.test/telegram/webhook/${a}`,
      );
      expect(urls.get("502")).toBe(
        `https://example.test/telegram/webhook/${b}`,
      );
      expect(
        await store.deployment(undefined, { workspaceId: b }),
      ).toMatchObject({
        active: true,
        webhookReady: true,
      });
    });
    test("webhooks isolate secrets, private messages, access buttons and outbound deliveries by workspace bot", async () => {
      const { service, received, urls } = botFixture("webhook");
      const original = await seed(false);
      const a = await additional(service, "Private Alpha");
      const b = await additional(service, "Private Beta");
      const bindings = [
        [a, "501"],
        [b, "502"],
      ] as const;
      const app = createApp(store, service, "https://example.test");
      const post = (path: string, secret: string, update: unknown) =>
        app.request(path, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-telegram-bot-api-secret-token": secret,
          },
          body: JSON.stringify(update),
        });
      for (const [id, bot] of bindings) {
        await service.saveWorkspaceBot(admin, id, credential(bot));
        await service.allowMember(
          admin,
          id,
          "101",
          (await store.read(id)).memberVersion,
        );
        expect(urls.get(bot)).toBe(
          `https://example.test/telegram/webhook/${id}`,
        );
        expect(
          (await store.deployment(undefined, { workspaceId: id })).active,
        ).toBe(true);
      }
      const secretA = await service.webhookSecret(a);
      const secretB = await service.webhookSecret(b);
      if (!secretA || !secretB)
        throw new Error("Missing workspace webhook secrets");
      expect(secretA).not.toBe(secretB);
      expect(
        (
          await post(
            `/telegram/webhook/${b}`,
            secretA,
            message(31, "wrong secret"),
          )
        ).status,
      ).toBe(401);
      expect(
        (await post("/telegram/webhook", secretB, message(31, "wrong secret")))
          .status,
      ).toBe(401);
      expect(
        (
          await post(
            `/telegram/webhook/${original.id}`,
            "test-webhook-secret",
            message(31, "wrong path"),
          )
        ).status,
      ).toBe(401);
      for (const [id, bot] of bindings) {
        const secret = id === a ? secretA : secretB;
        const path = `/telegram/webhook/${id}`;
        const update = message(31, `/ask private ${bot}`);
        expect(await (await post(path, secret, update)).json()).toMatchObject({
          accepted: true,
        });
        expect(await (await post(path, secret, update)).json()).toMatchObject({
          duplicate: true,
        });
        const w = await store.read(id);
        expect(w.runs).toHaveLength(1);
        expect(w.runs[0]).toMatchObject({
          actor: "101",
          task: `private ${bot}`,
        });
        expect(
          w.threads?.find((t) => t.id === w.runs[0]?.threadId)?.botId,
        ).toBe(bot);
        const delivery = await store.change(id, (current) =>
          deliver(current, "101", "101", `Reply from ${bot}`),
        );
        await new DeliveryWorker(store, service).send(id, delivery);
        expect(
          received
            .filter((c) => c.params.text === `Reply from ${bot}`)
            .map((c) => c.bot),
        ).toEqual([bot]);
      }
      const callback = (target: string) => ({
        id: "cb",
        from: { id: 303, is_bot: false },
        message: {
          message_id: 3,
          date: 1,
          chat: { id: 303, type: "private" },
          from: { id: 501, is_bot: true },
        },
        data: `request_access:${target}`,
      });
      await post(`/telegram/webhook/${a}`, secretA, {
        update_id: 32,
        callback_query: callback(b),
      });
      await post(`/telegram/webhook/${a}`, secretA, {
        update_id: 33,
        callback_query: callback(a),
      });
      expect((await service.access(admin, b)).requests).toHaveLength(0);
      expect((await service.access(admin, a)).requests).toMatchObject([
        { actor: "303" },
      ]);
      expect(
        received
          .filter((c) => c.method === "answerCallbackQuery")
          .map((c) => c.bot),
      ).toEqual(["501", "501"]);
      expect((await store.read(original.id)).runs).toHaveLength(0);
    });
    test("Mini App launch data is verified with the target workspace bot", async () => {
      const { service } = botFixture("webhook");
      await seed();
      const a = await additional(service, "Mini App Alpha");
      const b = await additional(service, "Mini App Beta");
      for (const [id, bot] of [
        [a, "701"],
        [b, "702"],
      ] as const) {
        await service.saveWorkspaceBot(admin, id, credential(bot));
        await service.register(admin, id);
        await service.allowMember(
          admin,
          id,
          "101",
          (await store.read(id)).memberVersion,
        );
      }
      const origin = "https://example.test";
      const app = createApp({
        store,
        setup: service,
        origin,
        encryptionKey: key,
      });
      const request = (path: string, initData: string, reference: string) =>
        app.request(path, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({ initData, reference }),
        });
      const signedA = signedMiniAppData(credential("701").botToken);
      const signedB = signedMiniAppData(credential("702").botToken);
      const task = taskReference(b, randomUUID());
      const browser = `browser_${b.replaceAll("-", "")}`;
      expect((await request("/mini-api/history", signedA, task)).status).toBe(
        401,
      );
      expect((await request("/mini-api/history", signedB, task)).status).toBe(
        404,
      );
      expect(
        (await request("/mini-api/browser/view", signedA, browser)).status,
      ).toBe(401);
      expect(
        (await request("/mini-api/browser/view", signedB, browser)).status,
      ).toBe(200);
    });
    test("polling the original and a dedicated bot keeps independent offsets and destinations for the same actor", async () => {
      const { service, responses } = botFixture("polling");
      const original = await seed(false);
      const extra = await additional(service, "Second polling bot");
      await service.saveWorkspaceBot(admin, extra, credential("503"));
      const receiver = new TelegramPoller(store, service);
      for (const [id, scope] of [
        [original.id, undefined],
        [extra, extra],
      ] as const) {
        await service.allowMember(
          admin,
          id,
          "101",
          (await store.read(id)).memberVersion,
        );
        await receiver.pollOnce(signal(), scope, 0);
        expect(await service.autoActivate(admin.id, scope)).toBe(true);
      }
      responses.set("999", [message(14, "/ask first")]);
      responses.set("503", [
        message(14, "/ask second"),
        message(25, "/ask second again"),
      ]);
      await Promise.all([
        receiver.pollOnce(signal(), undefined, 0),
        receiver.pollOnce(signal(), extra, 0),
      ]);
      expect((await store.read(original.id)).runs.map((r) => r.task)).toEqual([
        "first",
      ]);
      expect((await store.read(extra)).runs.map((r) => r.task)).toEqual([
        "second",
        "second again",
      ]);
      expect(
        (
          await store.pool.query(
            "SELECT bot_id,next_offset FROM telegram_polling ORDER BY bot_id",
          )
        ).rows,
      ).toEqual([
        { bot_id: "503", next_offset: "26" },
        { bot_id: "999", next_offset: "15" },
      ]);
    });
    test("polls before activation, persists cursor across restart and deduplicates updates", async () => {
      updates = async () => [
        { update_id: 10 },
        { update_id: 10 },
        { update_id: 11 },
      ];
      await poller.pollOnce(signal());
      expect((await state()).next_offset).toBe("12");
      expect((await store.pool.query("SELECT * FROM inbox")).rowCount).toBe(2);
      expect((await setup.progress(admin)).receiver.ready).toBe(true);
      updates = async (params) => {
        expect(params.offset).toBe(12);
        expect(params.timeout).toBe(25);
        return [];
      };
      await new TelegramPoller(store, setup).pollOnce(signal());
      expect(
        calls.some(
          (c) => c.method === "setWebhook" || c.method === "deleteWebhook",
        ),
      ).toBe(false);
    });
    test("crash after acceptance replays safely without advancing over a failed cursor save", async () => {
      await store.pool.query(
        "CREATE FUNCTION fail_cursor() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.next_offset=21 THEN RAISE EXCEPTION 'fixture write failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_cursor BEFORE UPDATE ON telegram_polling FOR EACH ROW EXECUTE FUNCTION fail_cursor()",
      );
      try {
        updates = async () => [{ update_id: 20 }, { update_id: 21 }];
        await expect(poller.pollOnce(signal())).rejects.toThrow();
        expect((await state()).next_offset).toBeNull();
        expect((await store.pool.query("SELECT * FROM inbox")).rowCount).toBe(
          1,
        );
      } finally {
        await store.pool.query(
          "DROP TRIGGER fail_cursor ON telegram_polling; DROP FUNCTION fail_cursor()",
        );
      }
      await store.pool.query("UPDATE telegram_polling SET retry_at=NULL");
      await new TelegramPoller(store, setup).pollOnce(signal());
      expect((await state()).next_offset).toBe("22");
      expect((await store.pool.query("SELECT * FROM inbox")).rowCount).toBe(2);
    });
    test("only one worker polls at a time and releases ownership after shutdown", async () => {
      const entered = Promise.withResolvers<void>();
      const gate = Promise.withResolvers<unknown>();
      updates = async (_params, options) => {
        entered.resolve();
        options?.signal?.addEventListener(
          "abort",
          () => gate.reject(options.signal?.reason),
          { once: true },
        );
        return gate.promise;
      };
      const abort = new AbortController();
      const first = poller.pollOnce(abort.signal);
      await entered.promise;
      await new TelegramPoller(store, setup).pollOnce(signal());
      expect(calls.filter((c) => c.method === "getUpdates")).toHaveLength(1);
      abort.abort();
      await expect(first).rejects.toThrow();
      updates = async () => [];
      await store.pool.query("UPDATE telegram_polling SET retry_at=NULL");
      await new TelegramPoller(store, setup).pollOnce(signal());
      expect((await setup.progress(admin)).receiver.ready).toBe(true);
    });
    test("existing webhook blocks polling without removing it or dropping updates", async () => {
      webhook = "https://other.example/telegram";
      await expect(poller.pollOnce(signal())).rejects.toThrow(
        "polling_webhook_conflict",
      );
      expect(calls.map((c) => c.method)).toEqual(["getWebhookInfo"]);
      expect((await setup.progress(admin)).receiver).toEqual({
        ready: false,
        error: "polling_webhook_conflict",
      });
    });
    test("rate limits persist across workers and errors do not expose message contents", async () => {
      updates = async () => {
        throw new TelegramError("telegram_rate_limited", "retry", 60);
      };
      await expect(poller.pollOnce(signal())).rejects.toThrow(
        "telegram_rate_limited",
      );
      await new TelegramPoller(store, setup).pollOnce(signal());
      expect(calls.filter((c) => c.method === "getUpdates")).toHaveLength(1);
      expect((await state()).ready_at).toBeNull();
      await store.pool.query("UPDATE telegram_polling SET retry_at=NULL");
      updates = async () => [
        { update_id: 1, message: { text: "private malformed content" } },
      ];
      await expect(poller.pollOnce(signal())).rejects.toThrow();
      const progress = JSON.stringify(await setup.progress(admin));
      expect(progress).toContain("polling_invalid_update");
      expect(progress).not.toContain("private malformed content");
      expect(progress).not.toContain("test-token");
      expect((await state()).next_offset).toBeNull();
    });
    test("idle cursor resets after a week so randomized lower update IDs are received", async () => {
      updates = async () => [{ update_id: 1000 }];
      await poller.pollOnce(signal());
      await store.pool.query(
        "UPDATE telegram_polling SET last_update_at=now()-interval '8 days'",
      );
      updates = async (params) => {
        expect(params.offset).toBeUndefined();
        return [{ update_id: 5 }];
      };
      await poller.pollOnce(signal());
      expect((await state()).next_offset).toBe("6");
    });
    test("polling readiness expires and token rotation invalidates old readiness", async () => {
      await seed();
      await poller.pollOnce(signal());
      expect((await setup.activate(admin)).active).toBe(true);
      await store.pool.query(
        "UPDATE telegram_polling SET ready_at=now()-interval '61 seconds'",
      );
      await expect(setup.activate(admin)).rejects.toThrow("setup_incomplete");
      await poller.pollOnce(signal());
      const d = await store.deployment();
      d.credentials.bot = encrypt(key, "bot", "999:rotated-token");
      await store.saveDeployment(store.pool, d);
      expect((await setup.progress(admin)).receiver.ready).toBe(false);
    });
    test("an allowed private message gets an activation notice before activation", async () => {
      const w = await seed(false);
      await setup.allowMember(admin, w.id, "101", w.memberVersion);
      updates = async () => [message(1, "hi"), message(2, "hi")];
      await poller.pollOnce(signal());
      expect((await store.read(w.id)).runs).toHaveLength(0);
      expect(
        (
          await store.pool.query(
            "SELECT update_id,state FROM control_deliveries ORDER BY update_id",
          )
        ).rows,
      ).toMatchObject([{ update_id: "1", state: "pending" }]);
      await deliverAccessHelp(store, setup);
      expect(calls.filter((c) => c.method === "sendMessage")).toMatchObject([
        {
          params: {
            chat_id: "101",
            text: "Telo setup is not complete yet. Ask a deployment admin to check the model settings and Telegram connection. The bot activates automatically when ready.",
          },
        },
      ]);
    });
    test("owner verification uses existing policy; pre-activation messages cannot start runs", async () => {
      const w = await seed(false);
      const token = await setup.identityToken(admin, w.id);
      updates = async () => [
        message(1, "/ask hello"),
        message(2, token.command),
        message(3, "/ask hello"),
      ];
      await poller.pollOnce(signal());
      const saved = await store.read(w.id);
      expect(saved.members.find((m) => m.id === "101")?.role).toBe("owner");
      expect(saved.members.find((m) => m.id === "101")?.active).toBe(true);
      expect(saved.runs).toHaveLength(0);
      expect(saved.tokens).toHaveLength(0);
      expect(
        (
          await store.pool.query("SELECT telegram_id FROM admins WHERE id=$1", [
            admin.id,
          ])
        ).rows[0].telegram_id,
      ).toBe("101");
      await setup.activate(admin);
      updates = async () => [
        message(4, "/ask unauthorized", 777),
        message(5, "/ask authorized"),
      ];
      await poller.pollOnce(signal());
      const active = await store.read(w.id);
      expect(active.runs).toHaveLength(1);
      expect(active.runs[0]?.actor).toBe("101");
    });
    test("activation without a Telegram owner keeps access closed until the web admin allows a member", async () => {
      const w = await seed(false);
      await poller.pollOnce(signal());
      await setup.activate(admin);
      expect((await setup.progress(admin)).active).toBe(true);
      expect((await setup.progress(admin)).workspaces[0]?.ownerVerified).toBe(
        false,
      );
      const access = await setup.access(admin, w.id);
      expect(access.members).toHaveLength(0);
      expect(access.requestUrl).toContain("start=access_");
      updates = async () => [message(10, "/ask denied")];
      await poller.pollOnce(signal());
      expect((await store.read(w.id)).runs).toHaveLength(0);
      await setup.allowMember(admin, w.id, "101", access.version);
      updates = async () => [message(11, "/ask allowed")];
      await poller.pollOnce(signal());
      expect((await store.read(w.id)).runs).toHaveLength(1);
      const allowed = await setup.access(admin, w.id);
      await setup.revokeMember(admin, w.id, "101", allowed.version);
      expect((await store.read(w.id)).runs[0]?.status).toBe("cancelled");
      updates = async () => [message(12, "/ask denied again")];
      await poller.pollOnce(signal());
      expect((await store.read(w.id)).runs).toHaveLength(1);
      updates = async () => [message(13, `/start access_${w.id}`, 303)];
      await poller.pollOnce(signal());
      expect(
        (
          await store.pool.query(
            "SELECT workspace_id FROM control_deliveries WHERE update_id=13",
          )
        ).rows[0]?.workspace_id,
      ).toBe(w.id);
      const pending = await store.change(w.id, (current) =>
        requestAccess(current, { actor: "202", chatId: "202" }),
      );
      const review = await setup.access(admin, w.id);
      await setup.decideAccess(
        admin,
        w.id,
        pending.id,
        "approved",
        review.version,
      );
      expect((await setup.access(admin, w.id)).members).toContainEqual({
        id: "202",
        role: "member",
      });
      const identity = await setup.identityToken(admin, w.id);
      updates = async () => [message(14, identity.command)];
      await poller.pollOnce(signal());
      expect(
        (await store.read(w.id)).members.find((m) => m.id === "101"),
      ).toMatchObject({
        role: "owner",
        active: true,
      });
      await expect(
        setup.access({ ...admin, id: randomUUID() }, w.id),
      ).rejects.toThrow("access_denied");
    });
    test("polling keeps the webhook boundary, and webhook mode still requires a receiver", async () => {
      await seed(false);
      await poller.pollOnce(signal());
      await expect(setup.register(admin)).rejects.toThrow(
        "webhook_disabled_in_polling_mode",
      );
      const app = createApp(store, setup, "http://localhost:3000");
      expect(
        (
          await app.request("/telegram/webhook", {
            method: "POST",
            headers: {
              "x-telegram-bot-api-secret-token": "test-webhook-secret",
            },
            body: JSON.stringify({ update_id: 10 }),
          })
        ).status,
      ).toBe(409);
      const webhookSetup = new SetupService(
        store,
        key,
        "https://example.test",
        () => telegram,
      );
      expect((await webhookSetup.progress(admin)).receiver.ready).toBe(false);
      await expect(webhookSetup.activate(admin)).rejects.toThrow(
        "setup_incomplete",
      );
      await expect(
        new TelegramPoller(store, webhookSetup).pollOnce(signal()),
      ).rejects.toThrow("polling_disabled");
      await expect(
        setup.progress({ ...admin, operator: false }),
      ).rejects.toThrow();
    });
  },
);
