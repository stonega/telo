import { createHash, randomUUID } from "node:crypto";
import { operator } from "../admin/auth.ts";
import { transaction } from "../db/pool.ts";
import type { Store } from "../db/repositories.ts";
import { type Admin, requireThat, type Workspace } from "../domain.ts";
import { decrypt, encrypt } from "../setup/credentials.ts";
import {
  type TranscriptionCatalog,
  type TranscriptionPin,
  type TranscriptionProvider,
  transcriptionInput,
} from "./config.ts";
import {
  type AudioMeta,
  type TranscriptionTransport,
  transcribeAudio,
} from "./providers.ts";

export class TranscriptionProviders {
  private cache = new Map<
    string,
    { text: string; timer: ReturnType<typeof setTimeout> }
  >();

  constructor(
    private store: Store,
    private key: string,
    private transport: TranscriptionTransport = fetch,
  ) {}

  private aad(p: Pick<TranscriptionProvider, "id" | "operatorId" | "type">) {
    return `transcription-provider:${p.operatorId}:${p.id}:${p.type}`;
  }

  forget(workspaceId: string) {
    for (const [key, entry] of this.cache) {
      if (key.startsWith(`${workspaceId}:`)) {
        clearTimeout(entry.timer);
        this.cache.delete(key);
      }
    }
  }

  async catalog(admin: Admin): Promise<TranscriptionCatalog> {
    operator(admin);
    const d = await this.store.deployment();
    return {
      version: d.version,
      providers: (d.transcriptionProviders ?? [])
        .filter((p) => p.operatorId === admin.id)
        .map(({ credential, operatorId: _owner, ...p }) => ({
          ...p,
          apiKeyConfigured: !!credential,
        })),
    };
  }

  async save(admin: Admin, value: unknown): Promise<TranscriptionCatalog> {
    operator(admin);
    const input = transcriptionInput.parse(value);
    await transaction(this.store.pool, async (sql) => {
      const d = await this.store.deployment(sql, true);
      requireThat(d.version === input.version, "version_conflict", 409);
      const old = d.transcriptionProviders?.find(
        (p) => p.id === input.id && p.operatorId === admin.id,
      );
      requireThat(!input.id || old, "transcription_provider_not_found", 404);
      requireThat(
        input.apiKey || (old?.type === input.type && old.credential),
        "transcription_provider_key_required",
      );
      const id = old?.id ?? randomUUID();
      const p: TranscriptionProvider = {
        id,
        operatorId: admin.id,
        version: (old?.version ?? 0) + 1,
        name: input.name,
        type: input.type,
        ...(input.model ? { model: input.model } : {}),
      };
      p.credential = input.apiKey
        ? encrypt(this.key, this.aad(p), input.apiKey)
        : old?.credential;
      d.transcriptionProviders = [
        ...(d.transcriptionProviders ?? []).filter((item) => item.id !== id),
        p,
      ];
      d.version++;
      await this.store.saveDeployment(sql, d);
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'transcription_provider.saved',$2)",
        [admin.id, id],
      );
    });
    return this.catalog(admin);
  }

  async remove(
    admin: Admin,
    id: string,
    version: number,
  ): Promise<TranscriptionCatalog> {
    operator(admin);
    await transaction(this.store.pool, async (sql) => {
      const d = await this.store.deployment(sql, true);
      requireThat(d.version === version, "version_conflict", 409);
      requireThat(
        d.transcriptionProviders?.some(
          (p) => p.id === id && p.operatorId === admin.id,
        ),
        "transcription_provider_not_found",
        404,
      );
      const workspaces = await sql.query(
        "SELECT data FROM workspaces WHERE operator_id=$1 FOR UPDATE",
        [admin.id],
      );
      requireThat(
        !workspaces.rows.some(
          ({ data: w }: { data: Workspace }) =>
            !w.deletion && w.chatModel?.transcriptionProviderId === id,
        ),
        "transcription_provider_in_use",
        409,
      );
      d.transcriptionProviders = d.transcriptionProviders?.filter(
        (p) => p.id !== id,
      );
      d.version++;
      await this.store.saveDeployment(sql, d);
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'transcription_provider.removed',$2)",
        [admin.id, id],
      );
    });
    return this.catalog(admin);
  }

  async pin(w: Workspace): Promise<TranscriptionPin | undefined> {
    const id = w.chatModel?.transcriptionProviderId;
    if (!id) return undefined;
    const p = (await this.store.deployment()).transcriptionProviders?.find(
      (item) => item.id === id && item.operatorId === w.operatorId,
    );
    requireThat(!w.deletion && p, "transcription_provider_not_found", 409);
    return {
      id: p.id,
      operatorId: p.operatorId,
      version: p.version,
      type: p.type,
      ...(p.model ? { model: p.model } : {}),
      chatRevision: w.chatModel?.revision ?? 0,
    };
  }

  async current(
    pin: TranscriptionPin,
    deployment?: Awaited<ReturnType<Store["deployment"]>>,
  ): Promise<TranscriptionProvider> {
    const p = (
      deployment ?? (await this.store.deployment())
    ).transcriptionProviders?.find(
      (item) => item.id === pin.id && item.operatorId === pin.operatorId,
    );
    requireThat(
      p &&
        p.version === pin.version &&
        p.type === pin.type &&
        (p.model ?? undefined) === (pin.model ?? undefined),
      "transcription_provider_changed",
      409,
    );
    return p;
  }

  async transcribe(
    workspaceId: string,
    pin: TranscriptionPin,
    bytes: Uint8Array,
    signal: AbortSignal,
    meta?: AudioMeta,
  ): Promise<string> {
    signal.throwIfAborted();
    const w = await this.store.read(workspaceId);
    requireThat(
      !w.deletion &&
        w.chatModel?.transcriptionProviderId === pin.id &&
        (w.chatModel?.revision ?? 0) === pin.chatRevision,
      "audio_plugin_disabled",
      409,
    );
    const provider = await this.current(pin);
    requireThat(provider.credential, "audio_provider_auth_failed", 502);

    const cacheKey = `${workspaceId}:${pin.id}:${pin.version}:${pin.chatRevision}:${meta?.languageHints?.join(",") ?? ""}:${createHash("sha256").update(bytes).digest("hex")}`;
    const cached = this.cache.get(cacheKey);
    const apiKey = decrypt(this.key, this.aad(provider), provider.credential);
    const text =
      cached?.text ??
      (await transcribeAudio(
        provider.type,
        apiKey,
        provider.model,
        bytes,
        signal,
        meta,
        this.transport,
      ));
    signal.throwIfAborted();

    const latest = await this.store.read(workspaceId);
    requireThat(
      !latest.deletion &&
        latest.chatModel?.transcriptionProviderId === pin.id &&
        (latest.chatModel?.revision ?? 0) === pin.chatRevision,
      "run_revoked",
      409,
    );
    await this.current(pin);

    if (!cached) {
      const timer = setTimeout(
        () => this.cache.delete(cacheKey),
        Math.min(5 * 60_000, latest.settings.retentionDays * 86400_000),
      );
      timer.unref();
      this.cache.set(cacheKey, { text, timer });
      while (this.cache.size > 32) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) {
          clearTimeout(this.cache.get(oldest)?.timer);
          this.cache.delete(oldest);
        }
      }
    }
    return text;
  }
}
