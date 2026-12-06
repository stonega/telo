import { z } from "zod";
import { operator } from "../admin/auth.ts";
import { deploymentOrigin } from "../admin/site.ts";
import {
  credentialsSchema,
  DEFAULT_MODEL_BASE_URL,
} from "../agent/model-settings.ts";
import { modelCapabilities, selectedModel } from "../agent/runtime.ts";
import { type Sql, transaction } from "../db/pool.ts";
import { coreWorkspaceData, type Store } from "../db/repositories.ts";
import {
  type Admin,
  type Deployment,
  Fault,
  requireThat,
  type Settings,
  type Workspace,
} from "../domain.ts";
import {
  ModelProviders,
  type ModelTransport,
  providerModelOptions,
} from "../models/service.ts";
import type { SearchTransport } from "../search/providers.ts";
import { SearchProviders } from "../search/service.ts";
import {
  type BotIdentity,
  registerWebhook,
  type Telegram,
  TelegramClient,
  telegramWebhookUrl,
} from "../telegram/client.ts";
import {
  pollingStatus,
  type TelegramTransport,
} from "../telegram/polling-state.ts";
import type { TranscriptionTransport } from "../transcription/providers.ts";
import { TranscriptionProviders } from "../transcription/service.ts";
import { AccessLinks } from "../workspaces/access-links.ts";
import { decideAccessRequest } from "../workspaces/access-requests.ts";
import { audit, revokeWork } from "../workspaces/policy.ts";
import { newWorkspace } from "../workspaces/service.ts";
import { decrypt, encrypt, hash, token } from "./credentials.ts";

function botSnapshot(identity: BotIdentity): NonNullable<Deployment["bot"]> {
  const activeUsernames = Array.from(
    new Set(
      (identity.active_usernames ?? [])
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  );
  return {
    id: String(identity.id),
    username: identity.username,
    visibleAll: !!identity.can_read_all_group_messages,
    ...(activeUsernames.length ? { activeUsernames } : {}),
    ...(identity.can_join_groups !== undefined
      ? { canJoinGroups: identity.can_join_groups }
      : {}),
    ...(identity.has_topics_enabled !== undefined
      ? { hasTopicsEnabled: identity.has_topics_enabled }
      : {}),
    ...(identity.allows_users_to_create_topics !== undefined
      ? { allowsUsersToCreateTopics: identity.allows_users_to_create_topics }
      : {}),
    ...(identity.has_topic_sidebar !== undefined
      ? { hasTopicSidebar: identity.has_topic_sidebar }
      : {}),
  };
}

export const botSettingsSchema = z
  .object({
    version: z.number().int().positive(),
    canJoinGroups: z.boolean().optional(),
    visibleAll: z.boolean().optional(),
    hasTopicsEnabled: z.boolean().optional(),
    allowsUsersToCreateTopics: z.boolean().optional(),
    hasTopicSidebar: z.boolean().optional(),
  })
  .strict();

function activationModelReady(d: Deployment, w: Workspace) {
  try {
    if (w.chatModel) {
      const selection = w.chatModel.selection;
      const provider = d.modelProviders?.find(
        (p) => p.id === selection.providerId && p.operatorId === w.operatorId,
      );
      if (!provider?.credential || !provider.models.includes(selection.model))
        return false;
      selectedModel(selection.model, providerModelOptions(provider, selection));
    } else {
      if (!d.credentials.model) return false;
      selectedModel(d.model, d);
    }
    return true;
  } catch (error) {
    if (error instanceof Fault || error instanceof z.ZodError) return false;
    throw error;
  }
}
export class SetupService {
  readonly search: SearchProviders;
  readonly transcription: TranscriptionProviders;
  readonly models: ModelProviders;
  readonly accessLinks: AccessLinks;
  constructor(
    public store: Store,
    private key: string,
    private origin: string,
    private transport: (token: string) => Telegram = (t) =>
      new TelegramClient(t),
    public readonly telegramTransport: TelegramTransport = "webhook",
    modelTransport: ModelTransport = fetch,
    searchTransport: SearchTransport = fetch,
    transcriptionTransport: TranscriptionTransport = fetch,
  ) {
    this.models = new ModelProviders(store, key, modelTransport);
    this.search = new SearchProviders(store, key, searchTransport);
    this.transcription = new TranscriptionProviders(
      store,
      key,
      transcriptionTransport,
    );
    this.accessLinks = new AccessLinks(key);
  }
  async client(d?: Deployment) {
    d ??= await this.store.deployment();
    requireThat(d.credentials.bot, "bot_not_configured", 409);
    return this.transport(decrypt(this.key, "bot", d.credentials.bot));
  }
  async receiverStatus(d: Deployment, sql: Sql = this.store.pool) {
    return this.telegramTransport === "polling"
      ? pollingStatus(sql, d)
      : { ready: d.webhookReady, error: undefined };
  }
  async progress(admin: Admin) {
    operator(admin);
    const d = await this.store.deployment();
    const origin = deploymentOrigin(d, this.origin);
    const { rows: bots } = await this.store.pool.query<{
      workspace_id: string;
      version: number;
      bot: Deployment["bot"] | null;
      webhook_ready: boolean;
    }>(
      `SELECT b.workspace_id,b.version,b.bot,b.webhook_ready FROM workspace_telegram_bots b
       JOIN workspaces w ON w.id=b.workspace_id WHERE w.operator_id=$1`,
      [admin.id],
    );
    const workspaceBots = new Map(
      bots.map((b) => [
        b.workspace_id,
        {
          version: b.version,
          bot: b.bot ?? undefined,
          webhookReady: b.webhook_ready,
          webhookUrl: telegramWebhookUrl(origin, b.workspace_id),
        },
      ]),
    );
    const workspaces = (await this.store.all())
      .filter((w) => w.operatorId === admin.id)
      .map((w) => ({
        id: w.id,
        version: w.version,
        telegram: workspaceBots.get(w.id),
        settings: w.settings,
        ownerVerified: w.members.some((m) => m.role === "owner"),
        skills: w.skills.map((s) => ({
          id: s.id,
          name: s.draft.name,
          enabled: s.enabled,
          published: s.published.length > 0,
        })),
        deleted: !!w.deletion,
        chatModelConfigured: !!w.chatModel,
        deletion: w.deletion,
      }));
    return {
      version: d.version,
      active: d.active,
      bot: d.bot,
      model: d.model,
      modelBaseUrl: d.modelBaseUrl ?? DEFAULT_MODEL_BASE_URL,
      thinkingLevel: d.thinkingLevel ?? "off",
      modelPricing: d.modelPricing,
      modelLimits: d.modelLimits,
      modelCapabilities: modelCapabilities(d.model, d),
      webhookReady: d.webhookReady,
      telegramWebhookUrl: telegramWebhookUrl(origin),
      telegramMiniAppUrl: `${origin}/mini`,
      telegramTransport: this.telegramTransport,
      receiver: await this.receiverStatus(d),
      paused: d.paused,
      credentials: { bot: !!d.credentials.bot, model: !!d.credentials.model },
      workspaces,
    };
  }
  async createWorkspace(admin: Admin, settings: Settings) {
    operator(admin);
    const w = newWorkspace(admin.id, settings);
    await transaction(this.store.pool, async (sql) => {
      await this.store.deployment(sql, true);
      const existing = await sql.query("SELECT 1 FROM workspaces LIMIT 1");
      await sql.query(
        "INSERT INTO workspaces(id,operator_id,data) VALUES($1,$2,$3)",
        [w.id, admin.id, JSON.stringify(coreWorkspaceData(w))],
      );
      if (existing.rowCount) {
        await sql.query(
          "INSERT INTO workspace_telegram_bots(workspace_id) VALUES($1)",
          [w.id],
        );
        await sql.query(
          "INSERT INTO workspace_github_apps(workspace_id) VALUES($1)",
          [w.id],
        );
      }
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'workspace.created',$2)",
        [admin.id, w.id],
      );
    });
    return { id: w.id };
  }
  async saveChatModel(admin: Admin, id: string, input: unknown) {
    await this.models.saveChat(admin, id, input);
    await this.autoActivate(admin.id, id);
    return this.models.workspace(admin, id);
  }
  private async workspaceBotAdmin(
    admin: Admin,
    id: string,
    sql: Sql = this.store.pool,
  ) {
    operator(admin);
    const result = await sql.query(
      "SELECT 1 FROM workspaces WHERE id=$1 AND operator_id=$2 AND NOT (data ? 'deletion')",
      [id, admin.id],
    );
    requireThat(result.rowCount, "access_denied", 403);
    return this.store.deployment(sql, { workspaceId: id });
  }
  async saveWorkspaceBot(
    admin: Admin,
    id: string,
    input: { version: number; botToken: string },
  ) {
    const saved = await this.workspaceBotAdmin(admin, id);
    requireThat(saved.version === input.version, "version_conflict", 409);
    if (!saved.telegramWorkspaceId) return this.saveCredentials(admin, input);
    const identity = await this.transport(input.botToken).call<BotIdentity>(
      "getMe",
    );
    requireThat(identity.is_bot && identity.username, "invalid_bot");
    const bot = botSnapshot(identity);
    await transaction(this.store.pool, async (sql) => {
      // Serialize identity claims with first-run setup and rotations of the original bot.
      await this.store.releaseDeletedDeploymentBot(sql);
      await this.store.releaseDeletedWorkspaceBots(sql);
      const deployment = await this.store.deployment(sql, true);
      const current = await this.workspaceBotAdmin(admin, id, sql);
      requireThat(current.version === input.version, "version_conflict", 409);
      requireThat(
        !current.bot || current.bot.id === bot.id,
        "workspace_bot_identity_locked",
        409,
      );
      const claimed = await sql.query(
        "SELECT 1 FROM workspace_telegram_bots WHERE bot->>'id'=$1 AND workspace_id<>$2",
        [bot.id, id],
      );
      requireThat(
        deployment.bot?.id !== bot.id && !claimed.rowCount,
        "telegram_bot_already_assigned",
        409,
      );
      const result = await sql.query(
        `UPDATE workspace_telegram_bots SET bot=$2,credential=$3,
         webhook_secret=coalesce(webhook_secret,$4),webhook_ready=false,active=false,version=version+1
         WHERE workspace_id=$1 AND version=$5`,
        [
          id,
          JSON.stringify(bot),
          encrypt(this.key, "bot", input.botToken),
          encrypt(this.key, "webhook", token()),
          input.version,
        ],
      );
      requireThat(result.rowCount, "version_conflict", 409);
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'bot.credentials_updated',$2)",
        [admin.id, id],
      );
    });
    return this.finishBotSave(admin, input.version + 1, id);
  }
  async saveCredentials(
    admin: Admin,
    input: z.infer<typeof credentialsSchema>,
  ): Promise<
    Awaited<ReturnType<SetupService["progress"]>> & {
      webhookRegistrationError?: string;
    }
  > {
    operator(admin);
    input = credentialsSchema.parse(input);
    let identity: BotIdentity | undefined;
    if (input.botToken) {
      identity = await this.transport(input.botToken).call<BotIdentity>(
        "getMe",
      );
      requireThat(identity.is_bot && identity.username, "invalid_bot");
    }
    const version = await transaction(this.store.pool, async (sql) => {
      const d = await this.store.deployment(sql, true);
      requireThat(d.version === input.version, "version_conflict", 409);
      const baseUrl =
        input.modelBaseUrl ?? d.modelBaseUrl ?? DEFAULT_MODEL_BASE_URL;
      requireThat(
        baseUrl === (d.modelBaseUrl ?? DEFAULT_MODEL_BASE_URL) ||
          !d.credentials.model ||
          input.modelKey,
        "new_endpoint_requires_api_key",
      );
      const modelChanged =
        (input.model !== undefined && input.model !== d.model) ||
        baseUrl !== (d.modelBaseUrl ?? DEFAULT_MODEL_BASE_URL);
      const modelLimits =
        input.modelLimits !== undefined
          ? input.modelLimits
          : modelChanged
            ? undefined
            : d.modelLimits;
      // Updating Telegram alone must remain possible for an older custom-model setup.
      if (
        Object.keys(input).some(
          (key) => key !== "version" && key !== "botToken",
        )
      )
        selectedModel(input.model ?? d.model, {
          modelBaseUrl: baseUrl,
          thinkingLevel: input.thinkingLevel ?? d.thinkingLevel,
          modelPricing: input.modelPricing ?? d.modelPricing,
          modelLimits,
        });
      if (identity && input.botToken) {
        await this.store.releaseDeletedWorkspaceBots(sql);
        const claimed = await sql.query(
          "SELECT 1 FROM workspace_telegram_bots WHERE bot->>'id'=$1",
          [String(identity.id)],
        );
        requireThat(!claimed.rowCount, "telegram_bot_already_assigned", 409);
        requireThat(
          !d.bot || d.bot.id === String(identity.id),
          "bot_identity_change_requires_new_deployment",
          409,
        );
        d.bot = botSnapshot(identity);
        d.credentials.bot = encrypt(this.key, "bot", input.botToken);
        d.webhookReady = false;
        d.active = false;
        d.credentials.webhook ??= encrypt(this.key, "webhook", token());
      }
      if (input.modelKey)
        d.credentials.model = encrypt(this.key, "model", input.modelKey);
      if (input.model) d.model = input.model;
      d.modelBaseUrl = baseUrl;
      d.modelLimits = modelLimits;
      if (input.thinkingLevel !== undefined)
        d.thinkingLevel = input.thinkingLevel;
      if (input.modelPricing !== undefined) d.modelPricing = input.modelPricing;
      d.version++;
      await this.store.saveDeployment(sql, d);
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'credentials.updated','deployment')",
        [admin.id],
      );
      return d.version;
    });
    if (identity) return this.finishBotSave(admin, version);
    await this.autoActivate(admin.id);
    return this.progress(admin);
  }
  private async finishBotSave(
    admin: Admin,
    version: number,
    workspaceId?: string,
  ) {
    let webhookRegistrationError: string | undefined;
    if (this.telegramTransport === "webhook") {
      try {
        await this.register(admin, workspaceId, version);
      } catch (error) {
        // The verified token was already saved. The operator can retry reception
        // separately. Never echo a raw upstream response or a credential.
        webhookRegistrationError =
          error instanceof Fault ? error.code : "webhook_registration_failed";
      }
    } else {
      await this.autoActivate(admin.id, workspaceId);
    }
    return { ...(await this.progress(admin)), webhookRegistrationError };
  }
  async identityToken(admin: Admin, id: string) {
    const raw = token();
    await this.store.change(id, (w) => {
      requireThat(
        w.operatorId === admin.id ||
          (admin.telegramId &&
            w.members.some((m) => m.id === admin.telegramId && m.active)),
        "access_denied",
        403,
      );
      requireThat(!w.deletion, "workspace_deleted", 410);
      w.tokens = w.tokens.filter(
        (t) => !(t.kind === "identity" && t.adminId === admin.id),
      );
      w.tokens.push({
        hash: hash(raw),
        actor: "",
        kind: "identity",
        adminId: admin.id,
        expiresAt: new Date(Date.now() + 900000).toISOString(),
      });
    });
    const d = await this.store.deployment(undefined, { workspaceId: id });
    requireThat(d.bot, "bot_not_configured", 409);
    return {
      command: `/start verify_${raw}`,
      url: `https://t.me/${d.bot.username}?start=verify_${raw}`,
      expiresInMinutes: 15,
    };
  }
  async access(admin: Admin, id: string) {
    operator(admin);
    const w = await this.store.read(id);
    requireThat(w.operatorId === admin.id && !w.deletion, "access_denied", 403);
    const d = await this.store.deployment(undefined, { workspaceId: id });
    return {
      version: w.memberVersion,
      members: w.members
        .filter((member) => member.active)
        .map((member) => ({
          id: member.id,
          role: member.role,
        })),
      requests: (w.accessRequests ?? []).filter(
        (request) => request.status === "pending",
      ),
      ...this.accessLinks.view(w, d.bot),
    };
  }
  async allowMember(admin: Admin, id: string, actor: string, version: number) {
    operator(admin);
    await this.store.change(id, (w) => {
      requireThat(
        w.operatorId === admin.id && !w.deletion,
        "access_denied",
        403,
      );
      requireThat(w.memberVersion === version, "version_conflict", 409);
      const member = w.members.find((item) => item.id === actor);
      requireThat(
        member?.role !== "owner",
        "owner_requires_host_recovery",
        409,
      );
      if (member) {
        member.active = true;
      } else w.members.push({ id: actor, role: "member", active: true });
      w.memberVersion++;
      audit(w, admin.id, "member.updated", actor, w.memberVersion);
    });
    return this.access(admin, id);
  }
  async revokeMember(admin: Admin, id: string, actor: string, version: number) {
    operator(admin);
    await this.store.change(id, (w) => {
      requireThat(
        w.operatorId === admin.id && !w.deletion,
        "access_denied",
        403,
      );
      requireThat(w.memberVersion === version, "version_conflict", 409);
      const member = w.members.find((item) => item.id === actor);
      requireThat(member && member.role !== "owner", "not_found", 404);
      member.active = false;
      w.memberVersion++;
      revokeWork(w);
      audit(w, admin.id, "access.revoked", actor, w.memberVersion);
    });
    return this.access(admin, id);
  }
  async decideAccess(
    admin: Admin,
    id: string,
    requestId: string,
    decision: "approved" | "rejected",
    version: number,
  ) {
    operator(admin);
    await this.store.change(id, async (w, sql) => {
      requireThat(
        w.operatorId === admin.id && !w.deletion,
        "access_denied",
        403,
      );
      const request = decideAccessRequest(
        w,
        admin.id,
        requestId,
        decision,
        version,
      );
      if (request.status === "approved")
        await sql.query(
          "INSERT INTO telegram_selections(actor,workspace_id) SELECT $1,id FROM legacy_telegram_workspaces WHERE id=$2 ON CONFLICT(actor) DO NOTHING",
          [request.actor, w.id],
        );
    });
    return this.access(admin, id);
  }
  async accountIdentityToken(
    operatorAdmin: Admin,
    accountId: string,
    workspaceId: string,
  ) {
    operator(operatorAdmin);
    const raw = token();
    await this.store.change(workspaceId, async (w, sql) => {
      requireThat(
        w.operatorId === operatorAdmin.id && !w.deletion,
        "access_denied",
        403,
      );
      const target = (
        await sql.query("SELECT id FROM admins WHERE id=$1", [accountId])
      ).rows[0];
      requireThat(target, "account_not_found", 404);
      w.tokens = w.tokens.filter(
        (t) => !(t.kind === "identity" && t.adminId === accountId),
      );
      w.tokens.push({
        hash: hash(raw),
        actor: "",
        kind: "identity",
        adminId: accountId,
        expiresAt: new Date(Date.now() + 900000).toISOString(),
      });
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'identity.link_issued',$2)",
        [operatorAdmin.id, accountId],
      );
    });
    const d = await this.store.deployment(undefined, { workspaceId });
    requireThat(d.bot, "bot_not_configured", 409);
    return {
      url: `https://t.me/${d.bot.username}?start=verify_${raw}`,
      command: `/start verify_${raw}`,
    };
  }
  async register(admin: Admin, workspaceId?: string, expectedVersion?: number) {
    operator(admin);
    requireThat(
      this.telegramTransport === "webhook",
      "webhook_disabled_in_polling_mode",
      409,
    );
    const d = workspaceId
      ? await this.workspaceBotAdmin(admin, workspaceId)
      : await this.store.deployment();
    requireThat(
      expectedVersion === undefined || d.version === expectedVersion,
      "version_conflict",
      409,
    );
    const origin = deploymentOrigin(d, this.origin);
    requireThat(new URL(origin).protocol === "https:", "https_origin_required");
    requireThat(d.credentials.webhook, "bot_not_configured", 409);
    const result = await registerWebhook(
      await this.client(d),
      origin,
      decrypt(this.key, "webhook", d.credentials.webhook),
      d.telegramWorkspaceId,
    );
    await transaction(this.store.pool, async (sql) => {
      if (d.telegramWorkspaceId) {
        const deployment = await this.store.deployment(sql, true);
        requireThat(
          deploymentOrigin(deployment, this.origin) === origin,
          "version_conflict",
          409,
        );
        const updated = await sql.query(
          "UPDATE workspace_telegram_bots SET webhook_ready=true,version=version+1 WHERE workspace_id=$1 AND version=$2",
          [workspaceId, d.version],
        );
        requireThat(updated.rowCount, "version_conflict", 409);
        return;
      }
      const current = await this.store.deployment(sql, true);
      requireThat(current.version === d.version, "version_conflict", 409);
      current.webhookReady = true;
      current.version++;
      await this.store.saveDeployment(sql, current);
    });
    await this.autoActivate(admin.id, workspaceId);
    return result;
  }
  async autoActivate(operatorId?: string, workspaceId?: string) {
    if (workspaceId) {
      const d = await this.store.deployment(undefined, { workspaceId });
      if (d.telegramWorkspaceId) {
        if (d.active) return true;
        if (!d.bot || !(await this.receiverStatus(d)).ready) return false;
        const result = await transaction(this.store.pool, async (sql) => {
          const w = await this.store.read(workspaceId, sql, true);
          if (
            w.deletion ||
            (operatorId && w.operatorId !== operatorId) ||
            !activationModelReady(d, w) ||
            !w.skills.some((s) => s.enabled && s.published.length)
          )
            return false;
          const updated = await sql.query(
            "UPDATE workspace_telegram_bots SET active=true WHERE workspace_id=$1 AND version=$2",
            [workspaceId, d.version],
          );
          return !!updated.rowCount;
        });
        return result;
      }
    }
    if ((await this.store.deployment()).active) return true;
    return transaction(this.store.pool, async (sql) => {
      const d = await this.store.deployment(sql, true);
      if (d.active) return true;
      if (
        !d.bot ||
        !d.credentials.bot ||
        !(await this.receiverStatus(d, sql)).ready
      )
        return false;
      const rows = await sql.query<{ data: Workspace }>(
        "SELECT w.data FROM legacy_telegram_workspaces w JOIN admins a ON a.id=w.operator_id WHERE a.operator=true AND ($1::uuid IS NULL OR w.operator_id=$1) ORDER BY w.id FOR UPDATE OF w",
        [operatorId ?? null],
      );
      const ready = rows.rows
        .map((r) => r.data)
        .find(
          (w) =>
            !w.deletion &&
            w.skills.some((s) => s.enabled && s.published.length) &&
            activationModelReady(d, w),
        );
      if (!ready) return false;
      d.active = true;
      d.ownerVerified = rows.rows.some(
        (r) =>
          !r.data.deletion &&
          r.data.members.some((m) => m.role === "owner" && m.active),
      );
      d.version++;
      await this.store.saveDeployment(sql, d);
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'deployment.activated','deployment')",
        [ready.operatorId],
      );
      return true;
    });
  }
  async activate(admin: Admin) {
    operator(admin);
    await transaction(this.store.pool, async (sql) => {
      const d = await this.store.deployment(sql, true);
      const rows = await sql.query<{ data: Workspace }>(
        "SELECT data FROM legacy_telegram_workspaces WHERE operator_id=$1 FOR UPDATE",
        [admin.id],
      );
      const live = rows.rows.map((row) => row.data).filter((w) => !w.deletion);
      requireThat(
        d.bot &&
          d.credentials.bot &&
          (d.credentials.model || live.some((w) => w.chatModel)) &&
          (await this.receiverStatus(d, sql)).ready,
        "setup_incomplete",
        409,
      );
      if (d.credentials.model) selectedModel(d.model, d);
      for (const w of live.filter((w) => w.chatModel)) {
        const selected = await this.models.chat(w);
        if (selected) selectedModel(selected.model, selected.options);
      }
      requireThat(
        live.some((w) => w.skills.some((s) => s.enabled && s.published.length)),
        "workspace_and_skill_required",
        409,
      );
      if (d.active) return;
      d.active = true;
      d.ownerVerified = rows.rows.some((r) =>
        r.data.members.some(
          (m: { role: string; active: boolean }) =>
            m.role === "owner" && m.active,
        ),
      );
      d.version++;
      await this.store.saveDeployment(sql, d);
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,'deployment.activated','deployment')",
        [admin.id],
      );
    });
    return this.progress(admin);
  }
  private async persistBotSettings(
    admin: Admin,
    d: Deployment,
    identity: BotIdentity,
    action: "bot.settings_synced" | "bot.settings_updated",
  ) {
    await transaction(this.store.pool, async (sql) => {
      const bot = botSnapshot(identity);
      if (d.telegramWorkspaceId) {
        const saved = await sql.query(
          "UPDATE workspace_telegram_bots SET bot=$2,version=version+1 WHERE workspace_id=$1 AND version=$3",
          [d.telegramWorkspaceId, JSON.stringify(bot), d.version],
        );
        requireThat(saved.rowCount, "version_conflict", 409);
      } else {
        const current = await this.store.deployment(sql, true);
        requireThat(
          current.bot?.id === bot.id &&
            (action === "bot.settings_synced" || current.version === d.version),
          "version_conflict",
          409,
        );
        current.bot = bot;
        current.version++;
        await this.store.saveDeployment(sql, current);
      }
      await sql.query(
        "INSERT INTO operator_audit(actor,action,target) VALUES($1,$2,$3)",
        [admin.id, action, d.telegramWorkspaceId ?? "deployment"],
      );
    });
  }
  async syncBotSettings(admin: Admin, workspaceId?: string) {
    operator(admin);
    const d = workspaceId
      ? await this.workspaceBotAdmin(admin, workspaceId)
      : await this.store.deployment();
    requireThat(d.bot && d.credentials.bot, "bot_not_configured", 409);
    const client = await this.client(d);
    const identity = await client.call<BotIdentity>("getMe");
    requireThat(
      identity.is_bot && identity.username && String(identity.id) === d.bot.id,
      "invalid_bot",
      502,
    );
    await this.persistBotSettings(admin, d, identity, "bot.settings_synced");
    return this.progress(admin);
  }
  async saveBotSettings(
    admin: Admin,
    raw: z.infer<typeof botSettingsSchema>,
    workspaceId?: string,
  ) {
    operator(admin);
    const input = botSettingsSchema.parse(raw);
    const d = workspaceId
      ? await this.workspaceBotAdmin(admin, workspaceId)
      : await this.store.deployment();
    requireThat(d.bot && d.credentials.bot, "bot_not_configured", 409);
    requireThat(d.version === input.version, "version_conflict", 409);
    const params: Record<string, unknown> = {
      // Keep default callback_query_mode so callback_query.message remains available for authorization.
      callback_query_mode: "default",
    };
    if (input.canJoinGroups !== undefined)
      params.can_join_groups = input.canJoinGroups;
    if (input.visibleAll !== undefined)
      params.can_read_all_group_messages = input.visibleAll;
    if (input.hasTopicsEnabled !== undefined)
      params.has_topics_enabled = input.hasTopicsEnabled;
    if (input.allowsUsersToCreateTopics !== undefined)
      params.allows_users_to_create_topics = input.allowsUsersToCreateTopics;
    if (input.hasTopicSidebar !== undefined)
      params.has_topic_sidebar = input.hasTopicSidebar;
    const client = await this.client(d);
    await client.call<boolean>("setMySettings", params);
    const identity = await client.call<BotIdentity>("getMe");
    requireThat(
      identity.is_bot && identity.username && String(identity.id) === d.bot.id,
      "invalid_bot",
      502,
    );
    await this.persistBotSettings(admin, d, identity, "bot.settings_updated");
    return this.progress(admin);
  }
  async webhookSecret(workspaceId?: string) {
    const d = await this.store.deployment(
      undefined,
      workspaceId ? { workspaceId } : false,
    );
    if (d.telegramWorkspaceId !== workspaceId) return;
    return d.credentials.webhook
      ? decrypt(this.key, "webhook", d.credentials.webhook)
      : undefined;
  }
  async modelKey(expectedBaseUrl?: string) {
    const d = await this.store.deployment();
    requireThat(d.credentials.model, "model_not_configured", 409);
    requireThat(
      !expectedBaseUrl ||
        expectedBaseUrl === (d.modelBaseUrl ?? DEFAULT_MODEL_BASE_URL),
      "model_endpoint_changed",
      409,
    );
    return decrypt(this.key, "model", d.credentials.model);
  }
}
