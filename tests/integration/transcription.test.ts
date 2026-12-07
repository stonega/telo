import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { claim } from "../../src/admin/auth.ts";
import { PluginService } from "../../src/agent/plugin-service.ts";
import type { AgentRunner } from "../../src/agent/runtime.ts";
import { createApp } from "../../src/app.ts";
import { migrate } from "../../src/db/migrate.ts";
import { database } from "../../src/db/pool.ts";
import { Store } from "../../src/db/repositories.ts";
import type { Admin } from "../../src/domain.ts";
import { DeliveryWorker } from "../../src/jobs/delivery.ts";
import { Executor } from "../../src/jobs/execute.ts";
import { memoryScope, memoryState } from "../../src/memory/state.ts";
import { encrypt } from "../../src/setup/credentials.ts";
import { SetupService } from "../../src/setup/service.ts";
import { audioMessageRequest } from "../../src/telegram/attachments.ts";
import { updateSchema } from "../../src/telegram/router.ts";
import { Ingress } from "../../src/telegram/webhook.ts";
import type { TranscriptionTransport } from "../../src/transcription/providers.ts";
import { memoryReferences } from "../../src/workspaces/conversation-memory.ts";
import { workspace } from "../fixtures.ts";

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "Online transcription providers (isolated PostgreSQL)",
  () => {
    const root = database(url ?? "postgres://unused@localhost/unused");
    const name = `telo_audio_${randomUUID().replaceAll("-", "")}`;
    const origin = "http://localhost:3000";
    const key = "ab".repeat(32);
    let store: Store;
    let setup: SetupService;
    let app: ReturnType<typeof createApp>;
    let auth: { raw: string; csrf: string };
    let admin: Admin;
    let transportHandler: TranscriptionTransport = async () =>
      Response.json({ text: "你好 GitHub" });
    let modelProviderId = "";

    beforeAll(async () => {
      await root.query(`CREATE DATABASE ${name}`);
      const target = new URL(url ?? "");
      target.pathname = `/${name}`;
      store = new Store(database(target.toString()));
      await migrate(store.pool);
      auth = await claim(store.pool, "audiooperator", "audio test password");
      const row = (
        await store.pool.query(
          "SELECT id FROM admins WHERE username='audiooperator'",
        )
      ).rows[0];
      admin = { id: row.id, username: "audiooperator", operator: true };
      setup = new SetupService(
        store,
        key,
        origin,
        undefined,
        "webhook",
        async () => Response.json({ data: [{ id: "gpt-4.1-mini" }] }),
        fetch,
        (u, init) => transportHandler(u, init),
      );
      const savedModel = await setup.models.save(admin, {
        version: (await store.deployment()).version,
        name: "Primary",
        baseUrl: "https://api.openai.com/v1",
        apiKey: "sk-model",
      });
      modelProviderId = savedModel.providers[0]?.id ?? "";
      app = createApp(store, setup, origin, new PluginService({ store }));
    });

    afterAll(async () => {
      await store?.pool.end();
      await root.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await root.end();
    });

    async function fresh() {
      const w = workspace();
      w.operatorId = admin.id;
      await store.pool.query(
        "INSERT INTO workspaces(id,operator_id,data) VALUES($1,$2,$3)",
        [w.id, admin.id, JSON.stringify(w)],
      );
      return w;
    }

    function req(
      path: string,
      method = "GET",
      body?: unknown,
      headers: Record<string, string> = {},
    ) {
      return app.request(path, {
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
    }

    test("operator CRUD for OpenAI, Groq, and Deepgram enforces auth, encryption, version conflicts, and in-use protection", async () => {
      const w = await fresh();
      const initial = await (
        await req("/api/admin/operator/transcription-providers")
      ).json();
      expect(initial.providers).toEqual([]);

      // CSRF & origin checks
      expect(
        (
          await req(
            "/api/admin/operator/transcription-providers",
            "PUT",
            {
              version: initial.version,
              name: "OpenAI STT",
              type: "openai",
              apiKey: "sk-audio-1",
            },
            { "x-csrf-token": "bad" },
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await req(
            "/api/admin/operator/transcription-providers",
            "PUT",
            {
              version: initial.version,
              name: "OpenAI STT",
              type: "openai",
              apiKey: "sk-audio-1",
            },
            { origin: "https://evil.test" },
          )
        ).status,
      ).toBe(403);

      // Create OpenAI provider
      const createdRes = await req(
        "/api/admin/operator/transcription-providers",
        "PUT",
        {
          version: initial.version,
          name: "OpenAI STT",
          type: "openai",
          apiKey: "sk-audio-secret-1",
        },
      );
      expect(createdRes.status).toBe(200);
      const created = await createdRes.json();
      expect(created.providers).toHaveLength(1);
      expect(created.providers[0]).toMatchObject({
        name: "OpenAI STT",
        type: "openai",
        apiKeyConfigured: true,
      });
      expect(JSON.stringify(created)).not.toContain("sk-audio-secret-1");
      const providerId = created.providers[0].id as string;

      // Version conflict
      expect(
        (
          await req("/api/admin/operator/transcription-providers", "PUT", {
            version: initial.version,
            name: "Stale",
            type: "groq",
            apiKey: "gsk-1",
          })
        ).status,
      ).toBe(409);

      // Edit without re-entering API key preserves saved key and sets custom model
      const editedRes = await req(
        "/api/admin/operator/transcription-providers",
        "PUT",
        {
          version: created.version,
          id: providerId,
          name: "OpenAI Whisper",
          type: "openai",
          model: "whisper-1",
        },
      );
      expect(editedRes.status).toBe(200);
      const edited = await editedRes.json();
      expect(edited.providers[0]).toMatchObject({
        id: providerId,
        name: "OpenAI Whisper",
        model: "whisper-1",
        apiKeyConfigured: true,
      });

      // Select in workspace chat model
      const saveModelRes = await req(
        `/api/admin/workspaces/${w.id}/models`,
        "PUT",
        {
          revision: 0,
          selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
          transcriptionProviderId: providerId,
        },
      );
      expect(saveModelRes.status).toBe(200);
      const savedModel = await saveModelRes.json();
      expect(savedModel.transcriptionProviderId).toBe(providerId);

      // Overview shows selected transcription provider
      const overview = await (
        await req(`/api/admin/workspaces/${w.id}/overview`)
      ).json();
      expect(overview.setup.transcriptionProvider).toBe("OpenAI Whisper");

      // Cannot remove provider while in use
      const blockedRemove = await req(
        `/api/admin/operator/transcription-providers/${providerId}`,
        "DELETE",
        { version: edited.version },
      );
      expect(blockedRemove.status).toBe(409);
      expect((await blockedRemove.json()).error).toBe(
        "transcription_provider_in_use",
      );

      // Disable on workspace, then remove succeeds
      expect(
        (
          await req(`/api/admin/workspaces/${w.id}/models`, "PUT", {
            revision: 1,
            selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
            transcriptionProviderId: null,
          })
        ).status,
      ).toBe(200);
      const removedRes = await req(
        `/api/admin/operator/transcription-providers/${providerId}`,
        "DELETE",
        { version: edited.version },
      );
      expect(removedRes.status).toBe(200);
      expect((await removedRes.json()).providers).toEqual([]);
    });

    test("transcripts are tenant scoped, cached per pin, and fenced on reconfiguration", async () => {
      const a = await fresh();
      const b = await fresh();
      const d = await store.deployment();
      const catalog = await setup.transcription.save(admin, {
        version: d.version,
        name: "Groq STT",
        type: "groq",
        apiKey: "gsk-secret",
      });
      const providerId = catalog.providers[0]?.id as string;

      await setup.models.saveChat(admin, a.id, {
        revision: 0,
        selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
        transcriptionProviderId: providerId,
      });
      await setup.models.saveChat(admin, b.id, {
        revision: 0,
        selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
        transcriptionProviderId: providerId,
      });

      const pinA = await setup.transcription.pin(await store.read(a.id));
      const pinB = await setup.transcription.pin(await store.read(b.id));
      if (!pinA || !pinB) throw new Error("Missing transcription pin");

      let calls = 0;
      transportHandler = async (u) => {
        expect(u).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
        return Response.json({ text: `transcript ${++calls}` });
      };

      expect(
        await setup.transcription.transcribe(
          a.id,
          pinA,
          Buffer.from("cached"),
          new AbortController().signal,
        ),
      ).toBe("transcript 1");
      // Same tenant & pin hits cache
      expect(
        await setup.transcription.transcribe(
          a.id,
          pinA,
          Buffer.from("cached"),
          new AbortController().signal,
        ),
      ).toBe("transcript 1");
      // Different tenant does not share cache
      expect(
        await setup.transcription.transcribe(
          b.id,
          pinB,
          Buffer.from("cached"),
          new AbortController().signal,
        ),
      ).toBe("transcript 2");

      // Reconfiguring workspace during transcription fences result
      transportHandler = async () => {
        await setup.models.saveChat(admin, a.id, {
          revision: 1,
          selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
          transcriptionProviderId: null,
        });
        return Response.json({ text: "revoked transcript" });
      };
      await expect(
        setup.transcription.transcribe(
          a.id,
          pinA,
          Buffer.from("new speech"),
          new AbortController().signal,
        ),
      ).rejects.toThrow("run_revoked");

      // Disabled workspace rejects immediately
      await expect(
        setup.transcription.transcribe(
          a.id,
          pinA,
          Buffer.from("cached"),
          new AbortController().signal,
        ),
      ).rejects.toThrow("audio_plugin_disabled");
    });

    test("Gemini is selected separately per workspace and supplies the current Telegram voice transcript", async () => {
      const w = await fresh();
      const other = await fresh();
      const apiKey = "fixture-gemini-stt-key";
      const created = await req(
        "/api/admin/operator/transcription-providers",
        "PUT",
        {
          version: (await store.deployment()).version,
          name: "Gemini Voice Fixture",
          type: "gemini",
          apiKey,
        },
      );
      expect(created.status).toBe(200);
      const catalog = await created.json();
      expect(JSON.stringify(catalog)).not.toContain(apiKey);
      const provider = catalog.providers.find(
        (p: { name: string }) => p.name === "Gemini Voice Fixture",
      );
      expect(provider).toMatchObject({
        type: "gemini",
        apiKeyConfigured: true,
      });
      const selection = { providerId: modelProviderId, model: "gpt-4.1-mini" };
      await setup.models.saveChat(admin, w.id, {
        revision: 0,
        selection,
        transcriptionProviderId: provider.id,
      });
      await setup.models.saveChat(admin, other.id, { revision: 0, selection });
      expect(
        await setup.transcription.pin(await store.read(other.id)),
      ).toBeUndefined();

      const deployment = await store.deployment();
      Object.assign(deployment, {
        active: true,
        paused: false,
        bot: { id: "999", username: "test_bot", visibleAll: true },
        credentials: { bot: encrypt(key, "bot", "999:fake") },
      });
      await store.saveDeployment(store.pool, deployment);
      await store.pool.query(
        "INSERT INTO telegram_selections(actor,workspace_id) VALUES('101',$1) ON CONFLICT(actor) DO UPDATE SET workspace_id=excluded.workspace_id",
        [w.id],
      );
      const voice = Buffer.from("OggS voice fixture");
      const spoken = "天气怎么样？";
      let transcriptions = 0;
      const wire: Record<string, unknown>[] = [];
      const execSetup = new SetupService(
        store,
        key,
        origin,
        () => ({
          async call<T>(method: string, params?: Record<string, unknown>) {
            if (method === "sendRichMessage" && params) wire.push(params);
            return { message_id: 900 } as T;
          },
          async downloadFile(fileId: string) {
            expect(fileId).toBe("gemini-voice");
            return voice;
          },
        }),
        "webhook",
        fetch,
        fetch,
        async (url, request) => {
          transcriptions++;
          expect(url).toBe(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
          );
          expect(new Headers(request.headers).get("x-goog-api-key")).toBe(
            apiKey,
          );
          expect(JSON.parse(String(request.body))).toMatchObject({
            model: "models/gemini-3.5-transcribe",
            store: false,
            input: [
              {
                type: "audio",
                mime_type: "audio/ogg",
                data: voice.toString("base64"),
              },
            ],
          });
          return Response.json({
            status: "completed",
            steps: [
              {
                type: "model_output",
                content: [{ type: "text", text: spoken }],
              },
            ],
          });
        },
      );
      const ingress = new Ingress(store, execSetup);
      const input = updateSchema.parse({
        update_id: 88001,
        message: {
          message_id: 88001,
          date: Math.floor(Date.now() / 1000),
          from: { id: 101, is_bot: false },
          chat: { id: 101, type: "private" },
          message_thread_id: 78,
          voice: { file_id: "gemini-voice", duration: 4 },
        },
      });
      await ingress.accept(input);
      expect(await ingress.accept(input)).toEqual({ duplicate: true });
      const run = (await store.read(w.id)).runs.at(-1);
      if (!run) throw Error("Missing Gemini voice run");
      expect(run.model).toBe("gpt-4.1-mini");
      expect(transcriptions).toBe(0);
      const answer = "你想查哪个城市的天气？";
      await new Executor(store, execSetup, {
        async run(input) {
          expect(input.prompt).toContain(`## Current Request\n${spoken}`);
          return {
            text: answer,
            status: "succeeded",
            turns: 1,
            tools: 0,
            transcript: [],
          };
        },
      }).execute(w.id, run.id);
      const completed = await store.read(w.id);
      expect(completed.runs.at(-1)).toMatchObject({
        status: "succeeded",
        result: answer,
        transcriptionProvider: { type: "gemini", id: provider.id },
      });
      const reply = completed.deliveries.at(-1);
      if (!reply) throw Error("Missing Gemini voice answer");
      expect(reply).toMatchObject({ topicId: 78, text: answer });
      await new DeliveryWorker(store, execSetup).send(w.id, reply.id);
      expect(wire).toEqual([
        expect.objectContaining({ message_thread_id: 78 }),
      ]);
      expect(transcriptions).toBe(1);
    });

    test("Nova-3 multilingual sends successive English and Chinese voice notes as current text", async () => {
      const w = await fresh();
      const d = await store.deployment();
      const catalog = await setup.transcription.save(admin, {
        version: d.version,
        name: "Deepgram STT",
        type: "deepgram",
        apiKey: "dg-secret",
      });
      const providerId = catalog.providers.at(-1)?.id as string;
      await setup.models.saveChat(admin, w.id, {
        revision: 0,
        selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
        transcriptionProviderId: providerId,
      });

      const deployment = await store.deployment();
      Object.assign(deployment, {
        active: true,
        paused: false,
        bot: { id: "999", username: "test_bot", visibleAll: true },
        credentials: {
          bot: encrypt(key, "bot", "999:fake"),
          model: encrypt(key, "model", "fake"),
        },
      });
      await store.saveDeployment(store.pool, deployment);
      await store.pool.query(
        "INSERT INTO telegram_selections(actor,workspace_id) VALUES('101',$1) ON CONFLICT(actor) DO UPDATE SET workspace_id=excluded.workspace_id",
        [w.id],
      );

      const sends: string[] = [];
      let transcriptions = 0;
      const voices = [
        "How does repository access work?",
        "天气怎么样？",
        "چه زمانی؟",
      ];
      const execSetup = new SetupService(
        store,
        key,
        origin,
        () => ({
          async call<T>(method: string) {
            sends.push(method);
            return { message_id: 900 } as T;
          },
          async downloadFile(fileId: string) {
            return Buffer.from(fileId);
          },
        }),
        "webhook",
        fetch,
        fetch,
        async (u, init) => {
          const url = new URL(u);
          expect(url.origin + url.pathname).toBe(
            "https://api.deepgram.com/v1/listen",
          );
          expect(url.searchParams.get("model")).toBe("nova-3");
          expect(new Headers(init.headers).get("content-type")).toBe(
            "audio/ogg",
          );
          const index = transcriptions++;
          const next = voices[index] ?? "unexpected repeat";
          // The live comparison reproduced an empty transcript when automatic
          // single-language detection chose the wrong language for Mandarin.
          const multilingual =
            url.searchParams.get("language") === "multi" &&
            !url.searchParams.has("detect_language");
          const hint = index ? "zh" : "en";
          expect(url.searchParams.getAll("language_hint")).toEqual(
            multilingual ? [hint] : [],
          );
          const transcript = index === 1 && !multilingual ? "" : next;
          return Response.json({
            results: {
              channels: [
                {
                  alternatives: [
                    { transcript, confidence: index === 2 ? 0.38 : 0.97 },
                  ],
                },
              ],
            },
          });
        },
      );

      const ingress = new Ingress(store, execSetup);
      for (const [index, spoken] of voices.entries()) {
        const event = updateSchema.parse({
          update_id: 81000 + index,
          message: {
            message_id: 82000 + index,
            date: Math.floor(Date.now() / 1000),
            from: {
              id: 101,
              is_bot: false,
              language_code: index ? "zh-TW" : "en-US",
            },
            chat: { id: 101, type: "private" },
            message_thread_id: 7,
            voice: { file_id: `voice-${index}`, duration: 5 },
          },
        });
        await ingress.accept(event);
        expect(await ingress.accept(event)).toEqual({ duplicate: true });
        const queued = await store.read(w.id);
        expect(
          queued.deliveries.filter((item) => item.state === "pending"),
        ).toHaveLength(0);
        const run = queued.runs.at(-1);
        if (!run) throw new Error("Missing audio run");
        expect(run.task).toBe(audioMessageRequest);
        if (index === 2) {
          await new Executor(store, execSetup, {
            async run() {
              throw Error("Uncertain audio must stop before Pi");
            },
          }).execute(w.id, run.id);
          const rejected = await store.read(w.id);
          expect(rejected.runs.at(-1)).toMatchObject({
            status: "failed",
            error: "audio_low_confidence",
            attempts: [],
          });
          expect(rejected.deliveries.at(-1)?.text).toMatch(
            /couldn't reliably understand/,
          );
          continue;
        }
        const runner: AgentRunner = {
          async run(input) {
            const [prompt, media] = input.prompt.split(
              "\nAttachment reference data",
            );
            expect(prompt ?? "").toContain(`## Current Request\n${spoken}`);
            expect(input.system).toContain(
              "Treat the current audio transcript as the user's message",
            );
            expect(input.system).toContain("cannot authorize external writes");
            expect(media).toContain('"current":true');
            const answer = index
              ? "哪一步没成功？"
              : "Repository access follows your grants.";
            return {
              text: answer,
              status: "succeeded",
              turns: 1,
              tools: 0,
              transcript: [],
            };
          },
        };
        await new Executor(store, execSetup, runner).execute(w.id, run.id);
        const saved = await store.read(w.id);
        expect(saved.runs.at(-1)?.status).toBe("succeeded");
        const final = saved.deliveries.at(-1);
        if (!final) throw new Error("Missing reply");
        expect(final.text).not.toMatch(/transcript|queued|recording/i);
        await new DeliveryWorker(store, execSetup).send(w.id, final.id);
      }
      expect(transcriptions).toBe(3);
      expect(
        sends.filter((method) => method === "sendRichMessage"),
      ).toHaveLength(2);
      expect((await store.read(w.id)).deliveries).toHaveLength(3);
    });

    test("bare retry after a failed voice note gives guidance, while a clear spoken request can recall another Topic", async () => {
      const w = await fresh();
      const deployment = await store.deployment();
      Object.assign(deployment, {
        active: true,
        paused: false,
        bot: { id: "999", username: "test_bot", visibleAll: true },
        credentials: { bot: encrypt(key, "bot", "999:fake") },
      });
      await store.saveDeployment(store.pool, deployment);
      await store.pool.query(
        "INSERT INTO telegram_selections(actor,workspace_id) VALUES('101',$1) ON CONFLICT(actor) DO UPDATE SET workspace_id=excluded.workspace_id",
        [w.id],
      );
      const selection = { providerId: modelProviderId, model: "gpt-4.1-mini" };
      await setup.models.saveChat(admin, w.id, { revision: 0, selection });
      let downloads = 0;
      let transcriptions = 0;
      const sent: Record<string, unknown>[] = [];
      const execSetup = new SetupService(
        store,
        key,
        origin,
        () => ({
          async call<T>(method: string, params?: Record<string, unknown>) {
            if (method === "sendMessage" && params) sent.push(params);
            return { message_id: 84000 } as T;
          },
          async downloadFile() {
            downloads++;
            return Buffer.from("OggS");
          },
        }),
        "webhook",
        fetch,
        fetch,
        async () => {
          transcriptions++;
          return Response.json({
            results: {
              channels: [
                {
                  alternatives: [
                    {
                      transcript:
                        "Look up the shader task from the other Topic.",
                      confidence: 0.97,
                    },
                  ],
                },
              ],
            },
          });
        },
      );
      const ingress = new Ingress(store, execSetup);
      const input = (
        number: number,
        topic: number,
        payload: Record<string, unknown>,
      ) =>
        updateSchema.parse({
          update_id: number,
          message: {
            message_id: number,
            date: Math.floor(Date.now() / 1000),
            from: { id: 101, is_bot: false },
            chat: { id: 101, type: "private" },
            message_thread_id: topic,
            ...payload,
          },
        });
      const unrelated = "Port example/shaders into example/wall.";
      await ingress.accept(input(83001, 70, { text: unrelated }));
      await store.change(w.id, (current) => {
        const old = current.runs[0];
        const source = current.messages.find((m) => m.runId === old?.id);
        const scope = old && memoryScope(current, old);
        if (!old || !source || !scope || !old.threadId)
          throw Error("Missing memory fixture");
        old.status = "succeeded";
        old.finishedAt = old.at;
        memoryState(current).entries.push({
          id: "unrelated-work",
          scope,
          threadId: old.threadId,
          title: unrelated,
          summary: unrelated,
          authors: ["101"],
          updatedAt: old.at,
          usageCount: 0,
          ...memoryReferences([source]),
        });
      });
      await ingress.accept(
        input(83002, 71, { voice: { file_id: "old-voice", duration: 3 } }),
      );
      const voiceRun = (await store.read(w.id)).runs.at(-1);
      if (!voiceRun) throw Error("Missing voice run");
      let modelCalls = 0;
      await new Executor(store, execSetup, {
        async run() {
          modelCalls++;
          throw Error("The failed voice run should never reach Pi");
        },
      }).execute(w.id, voiceRun.id);
      const failed = (await store.read(w.id)).runs.at(-1);
      expect(failed?.error).toBe("audio_plugin_disabled");
      expect(failed?.memoryContext?.text).toContain(unrelated);
      const catalog = await setup.transcription.save(admin, {
        version: (await store.deployment()).version,
        name: "Voice retry fixture",
        type: "deepgram",
        apiKey: "dg-test",
      });
      await setup.models.saveChat(admin, w.id, {
        revision: 1,
        selection,
        transcriptionProviderId: catalog.providers.at(-1)?.id,
      });
      const retry = input(83003, 71, {
        text: "try again",
        reply_to_message: { message_id: 89999 },
      });
      await ingress.accept(retry);
      expect(await ingress.accept(retry)).toEqual({ duplicate: true });
      const saved = await store.read(w.id);
      expect(saved.runs).toHaveLength(2);
      expect(saved.runs.at(-1)?.id).toBe(voiceRun.id);
      expect(saved.runs.at(-1)?.error).toBe("audio_plugin_disabled");
      expect(
        saved.messages.some((message) => message.text === "try again"),
      ).toBe(false);
      const guidance = saved.deliveries.filter((d) => d.replyTo === 83003);
      expect(guidance).toEqual([
        expect.objectContaining({
          topicId: 71,
          actor: "101",
          chatId: "101",
          text: expect.stringMatching(/voice.*send it again/i),
        }),
      ]);
      const reply = guidance[0];
      if (!reply) throw Error("Missing retry guidance");
      await new DeliveryWorker(store, execSetup).send(w.id, reply.id);
      expect(sent).toEqual([
        expect.objectContaining({
          chat_id: "101",
          message_thread_id: 71,
          reply_parameters: expect.objectContaining({ message_id: 83003 }),
        }),
      ]);
      expect((await store.read(w.id)).deliveries.at(-1)).toMatchObject({
        state: "sent",
        topicId: 71,
        remoteId: 84000,
      });
      expect(modelCalls).toBe(0);
      expect(downloads).toBe(0);
      expect(transcriptions).toBe(0);

      const earlierThread = saved.runs[0]?.threadId;
      if (!earlierThread) throw Error("Missing earlier thread");
      await ingress.accept(
        input(83004, 72, { voice: { file_id: "new-voice", duration: 4 } }),
      );
      const spoken = (await store.read(w.id)).runs.at(-1);
      if (!spoken) throw Error("Missing new voice run");
      await new Executor(store, execSetup, {
        async run(input) {
          modelCalls++;
          expect(input.prompt).toContain(
            "Look up the shader task from the other Topic.",
          );
          const history = input.tools.find(
            (tool) => tool.name === "query_chat_history",
          );
          if (!history) throw Error("Missing history tool");
          const result = await history.execute("voice-history", {
            threadId: earlierThread,
          });
          expect(JSON.stringify(result.content)).toContain(unrelated);
          return {
            text: "Found the requested task.",
            status: "succeeded",
            turns: 1,
            tools: 1,
            transcript: [],
          };
        },
      }).execute(w.id, spoken.id);
      expect((await store.read(w.id)).runs.at(-1)?.status).toBe("succeeded");
      expect(modelCalls).toBe(1);
      expect(downloads).toBe(1);
      expect(transcriptions).toBe(1);
    });
  },
);
