import { createHash, sign } from "node:crypto";
import { z } from "zod";
import type { Config } from "../config.ts";
import { Fault, requireThat } from "../domain.ts";
import { ReleaseGitHub } from "../releases/github.ts";

export interface GitHubAppConfig {
  id: number;
  clientId: string;
  clientSecret: string;
  privateKey: string;
  slug: string;
  webhookSecret?: string;
  organization?: string;
}
const accountSchema = z.object({ login: z.string().min(1).max(100) });
export class GitHubRateLimitError extends Fault {
  constructor(readonly retryAt: number) {
    super("github_rate_limited", 503);
  }
}
const installationSchema = z.object({
  id: z.number().int().positive(),
  app_id: z.number().int().positive(),
  account: accountSchema,
  suspended_at: z.string().nullable(),
});
const repositorySchema = z.object({
  id: z.number().int().positive(),
  full_name: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
  default_branch: z.string().min(1).max(255).optional(),
  private: z.boolean().optional(),
  archived: z.boolean().optional(),
  disabled: z.boolean().optional(),
  pushed_at: z.iso.datetime().nullable().optional(),
  updated_at: z.iso.datetime().nullable().optional(),
  permissions: z
    .object({
      pull: z.boolean(),
      push: z.boolean(),
      admin: z.boolean(),
      triage: z.boolean().optional(),
      maintain: z.boolean().optional(),
    })
    .optional(),
});
export type GitHubRepository = z.infer<typeof repositorySchema>;
export const githubUsernameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^@/, ""))
  .pipe(z.string().regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/));
const memberSchema = z.object({
  id: z.number().int().positive().safe(),
  login: z.string().regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/),
});
export type GitHubMember = z.infer<typeof memberSchema>;
export interface GitHubMemberDirectory {
  connected: boolean;
  revision: number;
  account?: string;
  source?: "organization" | "personal";
  members: GitHubMember[];
}
export interface GitHubInstallation {
  id: number;
  account: string;
}
export interface GitHubInstallationDetails {
  id: number;
  account: GitHubMember & { type: "Organization" | "User" };
  repositorySelection?: "all" | "selected";
  permissions: Record<string, string | undefined>;
}
export interface GitHubOrganizationMembership {
  state: "active" | "pending";
  role: "admin" | "member";
}
export interface GitHubOrganizationPolicy {
  id: number;
  login: string;
  members_can_create_repositories?: boolean | null;
  members_can_create_public_repositories?: boolean | null;
  members_can_create_private_repositories?: boolean | null;
  members_can_create_internal_repositories?: boolean | null;
  members_allowed_repository_creation_type?: "all" | "private" | "none" | null;
}
export interface CreateRepositoryRequest {
  ownerType: "personal" | "organization";
  owner: string;
  name: string;
  description?: string;
  visibility: "public" | "private" | "internal";
  autoInit?: boolean;
  gitignoreTemplate?: string;
  licenseTemplate?: string;
}
export interface CreatedGitHubRepository {
  repository: GitHubRepository;
  url: string;
}
export class GitHubApp {
  releaseClient(repository: string, token: string) {
    return new ReleaseGitHub(repository, token, this.transport);
  }
  constructor(
    readonly config: GitHubAppConfig,
    private transport: typeof fetch = fetch,
  ) {}
  authorizationUrl(state: string, verifier: string, callback: string) {
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: callback,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    }).toString();
    return url.href;
  }
  get installUrl() {
    return `https://github.com/apps/${this.config.slug}/installations/new`;
  }
  async commitBot(token: string) {
    // An App can be renamed. Resolve its current slug with the same key that
    // minted the installation token, then get the bot's distinct user ID.
    const app = z
      .object({
        id: z.literal(this.config.id),
        slug: z.string().regex(/^[a-z0-9-]{1,100}$/),
      })
      .safeParse(await this.request("https://api.github.com/app", this.jwt()));
    requireThat(app.success, "github_app_bot_invalid", 502);
    const login = `${app.data.slug}[bot]`;
    const bot = z
      .object({
        type: z.literal("Bot"),
        login: z.literal(login),
        id: z.number().int().positive().safe(),
      })
      .safeParse(
        await this.request(
          `https://api.github.com/users/${encodeURIComponent(login)}`,
          token,
        ),
      );
    requireThat(bot.success, "github_app_bot_invalid", 502);
    return { login, id: bot.data.id };
  }
  private async request(
    url: string,
    token?: string,
    body?: unknown,
    signal?: AbortSignal,
    method?: "PATCH",
    metadata?: { headers?: Headers; empty?: boolean; rawText?: boolean },
  ) {
    try {
      signal?.throwIfAborted();
      const response = await this.transport(url, {
        method: method ?? (body === undefined ? "GET" : "POST"),
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "X-GitHub-Api-Version": "2026-03-10",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.any([
          AbortSignal.timeout(10000),
          ...(signal ? [signal] : []),
        ]),
      });
      if (response.status === 403 || response.status === 429) {
        const error = z
          .object({ message: z.string() })
          .safeParse(await response.json().catch(() => null));
        if (
          response.status === 429 ||
          response.headers.get("x-ratelimit-remaining") === "0" ||
          response.headers.has("retry-after") ||
          (error.success &&
            /secondary rate limit|abuse detection/i.test(error.data.message))
        ) {
          const after = Number(response.headers.get("retry-after"));
          const reset = Number(response.headers.get("x-ratelimit-reset"));
          throw new GitHubRateLimitError(
            Math.max(
              Date.now() + 60000,
              Number.isFinite(after) ? Date.now() + after * 1000 : 0,
              response.headers.get("x-ratelimit-remaining") === "0" &&
                Number.isFinite(reset)
                ? reset * 1000
                : 0,
            ),
          );
        }
      }
      if ([401, 403, 404].includes(response.status))
        throw new Fault("github_access_denied", 403);
      if (
        response.status === 422 &&
        url.startsWith("https://api.github.com/app/installations/") &&
        url.endsWith("/access_tokens")
      ) {
        const error = z
          .object({ message: z.string() })
          .safeParse(await response.json());
        if (
          error.success &&
          /permissions requested.*not granted/i.test(error.data.message)
        )
          throw new Fault("github_app_permissions_missing", 409);
      }
      requireThat(response.ok, "github_unavailable", 502);
      if (metadata) metadata.headers = response.headers;
      if (metadata?.empty) return undefined;
      if (metadata?.rawText && typeof response.text === "function")
        return await response.text();
      return await response.json();
    } catch (error) {
      if (error instanceof Fault) throw error;
      throw new Fault("github_unavailable", 502);
    }
  }
  async webhookDeliveries(cursor?: string) {
    const parameters = new URLSearchParams({ per_page: "100" });
    if (cursor) parameters.set("cursor", cursor);
    const metadata: { headers?: Headers; rawText?: boolean } = {
      rawText: true,
    };
    const raw = await this.request(
      `https://api.github.com/app/hook/deliveries?${parameters}`,
      this.jwt(),
      undefined,
      undefined,
      undefined,
      metadata,
    );
    const data =
      typeof raw === "string"
        ? JSON.parse(raw.replace(/"id"\s*:\s*([1-9]\d*)/g, '"id":"$1"'))
        : raw;
    const items = z
      .array(
        z.object({
          id: z.union([
            z.string().regex(/^[1-9]\d{0,19}$/),
            z.number().int().positive().transform(String),
          ]),
          guid: z.string().max(100),
          status_code: z
            .number()
            .nullable()
            .transform((v) => v ?? 0),
          delivered_at: z.string().datetime(),
        }),
      )
      .max(100)
      .parse(data);
    const next = /<([^>]+)>;\s*rel="next"/.exec(
      metadata.headers?.get("link") ?? "",
    )?.[1];
    return {
      items,
      cursor: next
        ? (new URL(next).searchParams.get("cursor") ?? undefined)
        : undefined,
    };
  }
  async redeliverWebhook(id: number | string) {
    const deliveryId =
      typeof id === "number" && Number.isSafeInteger(id) && id > 0
        ? String(id)
        : typeof id === "string" && /^[1-9]\d{0,19}$/.test(id)
          ? id
          : "";
    requireThat(deliveryId.length > 0, "invalid_github_delivery");
    await this.request(
      `https://api.github.com/app/hook/deliveries/${deliveryId}/attempts`,
      this.jwt(),
      {},
      undefined,
      undefined,
      { empty: true },
    );
  }
  async exchange(code: string, verifier: string, callback: string) {
    const data = await this.request(
      "https://github.com/login/oauth/access_token",
      undefined,
      {
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        code,
        code_verifier: verifier,
        redirect_uri: callback,
      },
    );
    const result = this.userToken(data);
    const user = await this.user(result.token);
    return { ...result, login: user.login, id: user.id };
  }
  private userToken(data: unknown) {
    const result = z
      .object({
        access_token: z.string().min(1).max(8192),
        refresh_token: z.string().min(1).max(8192).optional(),
        expires_in: z.number().int().positive().max(31536000).optional(),
      })
      .safeParse(data);
    requireThat(result.success, "github_authorization_failed", 400);
    return {
      token: result.data.access_token,
      refreshToken: result.data.refresh_token,
      expiresAt: result.data.expires_in
        ? new Date(Date.now() + result.data.expires_in * 1000).toISOString()
        : undefined,
    };
  }
  async user(token: string) {
    return accountSchema
      .extend({ id: z.number().int().positive().safe() })
      .parse(await this.request("https://api.github.com/user", token));
  }
  async refresh(refreshToken: string) {
    return this.userToken(
      await this.request(
        "https://github.com/login/oauth/access_token",
        undefined,
        {
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        },
      ),
    );
  }
  private async pages(
    token: string,
    path: string,
    field?: string,
    signal?: AbortSignal,
  ): Promise<unknown[]> {
    const result: unknown[] = [];
    for (let page = 1; page <= 20; page++) {
      const data = await this.request(
        `https://api.github.com${path}?per_page=100&page=${page}`,
        token,
        undefined,
        signal,
      );
      const items = z.array(z.unknown()).parse(field ? data[field] : data);
      result.push(...items);
      if (items.length < 100) return result;
    }
    throw new Fault("github_selection_too_large", 400);
  }
  async installations(token: string): Promise<GitHubInstallation[]> {
    return z
      .array(installationSchema)
      .parse(await this.pages(token, "/user/installations", "installations"))
      .filter((i) => i.app_id === this.config.id && !i.suspended_at)
      .map((i) => ({ id: i.id, account: i.account.login }));
  }
  async repositories(
    token: string,
    installationId: number,
  ): Promise<GitHubRepository[]> {
    requireThat(
      (await this.installations(token)).some((i) => i.id === installationId),
      "github_access_denied",
      403,
    );
    return z
      .array(repositorySchema)
      .parse(
        await this.pages(
          token,
          `/user/installations/${installationId}/repositories`,
          "repositories",
        ),
      );
  }
  private jwt() {
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const payload = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({ iat: now - 60, exp: now + 540, iss: this.config.clientId })}`;
    return `${payload}.${sign("RSA-SHA256", Buffer.from(payload), this.config.privateKey).toString("base64url")}`;
  }
  async metadataToken(installationId: number) {
    return z
      .object({
        token: z.string().min(1).max(8192),
        expires_at: z.string().datetime(),
      })
      .parse(
        await this.request(
          `https://api.github.com/app/installations/${installationId}/access_tokens`,
          this.jwt(),
          { permissions: { metadata: "read" } },
        ),
      );
  }
  async members(installationId: number, signal?: AbortSignal) {
    const timeout = AbortSignal.timeout(60000);
    const controller = new AbortController();
    const lookupSignal = AbortSignal.any([
      timeout,
      controller.signal,
      ...(signal ? [signal] : []),
    ]);
    try {
      return await this.fetchMembers(installationId, lookupSignal);
    } catch (error) {
      if (timeout.aborted) throw new Fault("github_members_timeout", 504);
      throw error;
    } finally {
      controller.abort();
    }
  }
  async installation(
    installationId: number,
    signal?: AbortSignal,
  ): Promise<GitHubInstallationDetails> {
    const installation = z
      .object({
        id: z.number().int().positive().optional(),
        app_id: z.number().int().positive(),
        account: memberSchema.extend({
          type: z.enum(["Organization", "User"]),
        }),
        suspended_at: z.string().nullable(),
        repository_selection: z.enum(["all", "selected"]).optional(),
        permissions: z.record(z.string(), z.string().optional()),
      })
      .parse(
        await this.request(
          `https://api.github.com/app/installations/${installationId}`,
          this.jwt(),
          undefined,
          signal,
        ),
      );
    requireThat(
      installation.app_id === this.config.id && !installation.suspended_at,
      "github_access_denied",
      403,
    );
    return {
      id: installation.id ?? installationId,
      account: installation.account,
      repositorySelection: installation.repository_selection,
      permissions: installation.permissions,
    };
  }
  private async fetchMembers(installationId: number, signal: AbortSignal) {
    const installation = await this.installation(installationId, signal);
    const organization = installation.account.type === "Organization";
    if (!organization)
      return {
        account: installation.account.login,
        source: "personal" as const,
        members: [memberSchema.parse(installation.account)],
      };
    requireThat(
      ["read", "write"].includes(installation.permissions.members ?? ""),
      "github_members_permission_missing",
      409,
    );
    const credential = z.object({ token: z.string().min(1).max(8192) }).parse(
      await this.request(
        `https://api.github.com/app/installations/${installationId}/access_tokens`,
        this.jwt(),
        {
          permissions: { members: "read" },
        },
        signal,
      ),
    );
    const members = new Map<number, GitHubMember>();
    for (const member of z
      .array(memberSchema)
      .parse(
        await this.pages(
          credential.token,
          `/orgs/${installation.account.login}/members`,
          undefined,
          signal,
        ),
      ))
      members.set(member.id, member);
    return {
      account: installation.account.login,
      source: "organization" as const,
      members: [...members.values()].sort((a, b) =>
        a.login.localeCompare(b.login),
      ),
    };
  }
  async member(username: string): Promise<GitHubMember> {
    const login = githubUsernameSchema.parse(username);
    let profile: unknown;
    try {
      profile = await this.request(`https://api.github.com/users/${login}`);
    } catch (error) {
      if (error instanceof Fault && error.code === "github_access_denied")
        throw new Fault("github_member_not_found", 400);
      throw error;
    }
    const result = memberSchema.extend({ type: z.string() }).parse(profile);
    requireThat(result.type === "User", "github_personal_account_required");
    return memberSchema.parse(result);
  }
  async installationRepositories(token: string): Promise<GitHubRepository[]> {
    // Installation permissions describe the App, not the authorizing user's role.
    return z
      .array(repositorySchema.omit({ permissions: true }))
      .parse(
        await this.pages(token, "/installation/repositories", "repositories"),
      );
  }
  async installationToken(
    installationId: number,
    repositoryIds: number[],
    permission:
      | "metadata"
      | "contents"
      | "issues"
      | "publish"
      | "coding_read"
      | "issues_read"
      | "pulls_read"
      | "pulls_write"
      | "merge"
      | "release"
      | "release_read"
      | "review" = "contents",
  ) {
    requireThat(
      repositoryIds.length > 0 && repositoryIds.length <= 12,
      "github_repository_not_connected",
      409,
    );
    const data = await this.request(
      `https://api.github.com/app/installations/${installationId}/access_tokens`,
      this.jwt(),
      {
        repository_ids: repositoryIds,
        permissions:
          permission === "metadata"
            ? { metadata: "read" }
            : permission === "release"
              ? { contents: "write" }
              : permission === "release_read"
                ? { contents: "read", checks: "read", statuses: "read" }
                : permission === "review"
                  ? { pull_requests: "write", issues: "write" }
                  : permission === "pulls_write"
                    ? { pull_requests: "write" }
                    : permission === "merge"
                      ? { contents: "write", pull_requests: "read" }
                      : permission === "issues_read"
                        ? { issues: "read" }
                        : permission === "pulls_read"
                          ? { pull_requests: "read" }
                          : permission === "issues"
                            ? { issues: "write" }
                            : permission === "publish"
                              ? { contents: "write", pull_requests: "write" }
                              : permission === "coding_read"
                                ? { contents: "read", pull_requests: "read" }
                                : { contents: "read" },
      },
    );
    return z
      .object({
        token: z.string().min(1).max(8192),
        expires_at: z.string().datetime(),
      })
      .parse(data);
  }
  async codingPullStatus(token: string, repository: string, number: number) {
    const pr = z
      .object({
        number: z.number().int().positive(),
        state: z.enum(["open", "closed"]),
        merged: z.boolean(),
        head: z.object({
          ref: z.string(),
          sha: z.string().regex(/^[0-9a-f]{40}$/),
          repo: z.object({ full_name: z.string() }).nullable(),
        }),
      })
      .parse(
        await this.request(
          `https://api.github.com/repos/${repository}/pulls/${number}`,
          token,
        ),
      );
    return {
      number: pr.number,
      url: `https://github.com/${repository}/pull/${pr.number}`,
      branch: pr.head.ref,
      headSha: pr.head.sha,
      repoFullName: pr.head.repo?.full_name ?? null,
      state: (pr.merged ? "merged" : pr.state) as "open" | "merged" | "closed",
    };
  }
  async codingPull(token: string, repository: string, number: number) {
    const pr = await this.codingPullStatus(token, repository, number);
    requireThat(pr.state === "open", "coding_pr_closed", 409);
    requireThat(
      pr.repoFullName === repository,
      "coding_pr_target_changed",
      409,
    );
    return {
      number: pr.number,
      url: pr.url,
      branch: pr.branch,
      headSha: pr.headSha,
      state: "open" as const,
    };
  }
  /** Application-owned PR operations; never exposed as an arbitrary model tool. */
  async reviewResource(
    token: string,
    repository: string,
    path: string,
    body?: unknown,
    method?: "PATCH",
  ) {
    requireThat(
      /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository),
      "github_repository_not_connected",
      409,
    );
    requireThat(
      /^(?:pulls\/[1-9]\d*(?:\/files|\/reviews)?|pulls\/comments\/[1-9]\d*|issues\/[1-9]\d*(?:\/comments)?|issues\/comments\/[1-9]\d*)(?:\?per_page=100&page=[1-9]\d*)?$/.test(
        path,
      ),
      "invalid_github_item",
    );
    return this.request(
      `https://api.github.com/repos/${repository}/${path}`,
      token,
      body,
      undefined,
      method,
    );
  }
  /** Read-only resources used by the admin skill importer. */
  async skillResource(token: string, repository: string, path: string) {
    requireThat(
      /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) &&
        /^(?:|commits\/[^?]+|git\/trees\/[a-f0-9]{40}\?recursive=1|git\/blobs\/[a-f0-9]{40})$/.test(
          path,
        ),
      "invalid_github_skill_url",
    );
    return this.request(
      `https://api.github.com/repos/${repository}${path ? `/${path}` : ""}`,
      token,
    );
  }
  async repositoryStatistics(
    token: string,
    repository: string,
    signal: AbortSignal,
  ) {
    requireThat(
      /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository),
      "github_repository_not_connected",
      409,
    );
    return this.request(
      `https://api.github.com/repos/${repository}`,
      token,
      undefined,
      signal,
    );
  }
  async repositoryMetadata(
    token: string,
    repository: string,
    kind: "pulls" | "issues",
    parameters: URLSearchParams,
    number?: number,
    signal?: AbortSignal,
  ) {
    requireThat(
      /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository),
      "github_repository_not_connected",
      409,
    );
    requireThat(
      number === undefined || (Number.isSafeInteger(number) && number > 0),
      "invalid_github_item",
    );
    return this.request(
      `https://api.github.com/repos/${repository}/${kind}${number ? `/${number}` : `?${parameters}`}`,
      token,
      undefined,
      signal,
    );
  }
  /** Fixed, read-only PR detail endpoints; no model-supplied URLs or paths. */
  async pullRequestDetails(
    token: string,
    repository: string,
    number: number,
    resource: "files" | "reviews" | "comments",
    page: number,
    signal: AbortSignal,
  ) {
    requireThat(
      /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository),
      "github_repository_not_connected",
      409,
    );
    requireThat(
      Number.isSafeInteger(number) &&
        number > 0 &&
        ["files", "reviews", "comments"].includes(resource) &&
        Number.isSafeInteger(page) &&
        page >= 1 &&
        page <= 150,
      "invalid_github_item",
    );
    return this.request(
      `https://api.github.com/repos/${repository}/pulls/${number}/${resource}?per_page=20&page=${page}`,
      token,
      undefined,
      signal,
    );
  }
  async codingPublishedPull(
    token: string,
    repository: string,
    branch: string,
    sha: string,
    baseBranch: string,
  ) {
    const owner = repository.split("/")[0];
    const params = new URLSearchParams({
      head: `${owner}:${branch}`,
      state: "all",
      per_page: "100",
    });
    const pulls = z
      .array(
        z.object({
          number: z.number().int().positive(),
          state: z.enum(["open", "closed"]),
          draft: z.boolean(),
          head: z.object({
            ref: z.string(),
            sha: z.string(),
            repo: z.object({ full_name: z.string() }).nullable(),
          }),
          base: z.object({ ref: z.string() }),
        }),
      )
      .parse(
        await this.request(
          `https://api.github.com/repos/${repository}/pulls?${params}`,
          token,
        ),
      );
    const matching = pulls.filter(
      (p) =>
        p.state === "open" &&
        !p.draft &&
        p.head.ref === branch &&
        p.head.sha === sha &&
        p.head.repo?.full_name === repository &&
        p.base.ref === baseBranch,
    );
    if (matching.length !== 1) return;
    const number = matching[0]?.number;
    if (!number) return;
    return {
      number,
      url: `https://github.com/${repository}/pull/${number}`,
      branch,
      headSha: sha,
      state: "open" as const,
    };
  }
  async actOnPullRequest(
    token: string,
    repository: string,
    number: number,
    action: "merge" | "close",
    headSha: string,
    mergeMethod?: "merge" | "squash" | "rebase",
  ) {
    // One attempt only. A lost acknowledgement must never replay an external write.
    try {
      const response = await this.transport(
        `https://api.github.com/repos/${repository}/pulls/${number}${action === "merge" ? "/merge" : ""}`,
        {
          method: action === "merge" ? "PUT" : "PATCH",
          headers: {
            accept: "application/vnd.github+json",
            "content-type": "application/json",
            "X-GitHub-Api-Version": "2026-03-10",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(
            action === "merge"
              ? { sha: headSha, merge_method: mergeMethod }
              : { state: "closed" },
          ),
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        },
      );
      if ([401, 403, 404].includes(response.status))
        throw new Fault("github_pr_access_denied", 403);
      if (response.status === 409) throw new Fault("github_pr_changed", 409);
      if (response.status === 405)
        throw new Fault("github_pr_not_mergeable", 409);
      if ([400, 422, 429].includes(response.status))
        throw new Fault("github_pr_rejected", 409);
      requireThat(response.status === 200, "github_pr_outcome_unknown", 409);
      if (action === "merge") {
        const result = z
          .object({ merged: z.boolean() })
          .parse(await response.json());
        requireThat(result.merged, "github_pr_not_mergeable", 409);
      } else {
        z.object({
          number: z.literal(number),
          state: z.literal("closed"),
          merged: z.literal(false),
        }).parse(await response.json());
      }
      return {
        state: action === "merge" ? ("merged" as const) : ("closed" as const),
        url: `https://github.com/${repository}/pull/${number}`,
      };
    } catch (error) {
      if (error instanceof Fault) throw error;
      throw new Fault("github_pr_outcome_unknown", 409);
    }
  }
  async organizationMembership(
    userToken: string,
    org: string,
    signal?: AbortSignal,
  ): Promise<GitHubOrganizationMembership> {
    const login = githubUsernameSchema.parse(org);
    return z
      .object({
        state: z.enum(["active", "pending"]),
        role: z.enum(["admin", "member"]),
      })
      .parse(
        await this.request(
          `https://api.github.com/user/memberships/orgs/${login}`,
          userToken,
          undefined,
          signal,
        ),
      );
  }
  async organization(
    token: string,
    org: string,
    signal?: AbortSignal,
  ): Promise<GitHubOrganizationPolicy> {
    const login = githubUsernameSchema.parse(org);
    return z
      .object({
        id: z.number().int().positive().safe(),
        login: z.string().min(1).max(100),
        members_can_create_repositories: z.boolean().nullable().optional(),
        members_can_create_public_repositories: z
          .boolean()
          .nullable()
          .optional(),
        members_can_create_private_repositories: z
          .boolean()
          .nullable()
          .optional(),
        members_can_create_internal_repositories: z
          .boolean()
          .nullable()
          .optional(),
        members_allowed_repository_creation_type: z
          .enum(["all", "private", "none"])
          .nullable()
          .optional(),
      })
      .parse(
        await this.request(
          `https://api.github.com/orgs/${login}`,
          token,
          undefined,
          signal,
        ),
      );
  }
  async createRepository(
    userToken: string,
    input: CreateRepositoryRequest,
  ): Promise<CreatedGitHubRepository> {
    const owner = githubUsernameSchema.parse(input.owner);
    requireThat(
      /^[A-Za-z0-9_.-]{1,100}$/.test(input.name) &&
        input.name !== "." &&
        input.name !== "..",
      "github_repo_rejected",
      400,
    );
    const url =
      input.ownerType === "organization"
        ? `https://api.github.com/orgs/${owner}/repos`
        : "https://api.github.com/user/repos";
    const body =
      input.ownerType === "organization"
        ? {
            name: input.name,
            ...(input.description ? { description: input.description } : {}),
            visibility: input.visibility,
            private: input.visibility !== "public",
            ...(input.autoInit ? { auto_init: true } : {}),
            ...(input.gitignoreTemplate
              ? { gitignore_template: input.gitignoreTemplate }
              : {}),
            ...(input.licenseTemplate
              ? { license_template: input.licenseTemplate }
              : {}),
          }
        : {
            name: input.name,
            ...(input.description ? { description: input.description } : {}),
            private: input.visibility === "private",
            ...(input.autoInit ? { auto_init: true } : {}),
            ...(input.gitignoreTemplate
              ? { gitignore_template: input.gitignoreTemplate }
              : {}),
            ...(input.licenseTemplate
              ? { license_template: input.licenseTemplate }
              : {}),
          };
    // One attempt only: an ambiguous POST must never be replayed.
    try {
      const response = await this.transport(url, {
        method: "POST",
        headers: {
          accept: "application/vnd.github+json",
          "content-type": "application/json",
          "X-GitHub-Api-Version": "2026-03-10",
          authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (response.status === 401)
        throw new Fault("github_authorization_expired", 403);
      if (response.status === 403 || response.status === 429) {
        const error = z
          .object({ message: z.string().optional() })
          .safeParse(await response.json().catch(() => null));
        const message = error.success ? (error.data.message ?? "") : "";
        if (
          response.status === 429 ||
          response.headers.get("x-ratelimit-remaining") === "0" ||
          response.headers.has("retry-after") ||
          /secondary rate limit|abuse detection/i.test(message)
        )
          throw new Fault("github_rate_limited", 503);
        if (/resource not accessible by integration/i.test(message))
          throw new Fault("github_app_permissions_missing", 409);
        if (
          input.ownerType === "organization" &&
          /not allowed to create|cannot create|visibility|member privileges|organization/i.test(
            message,
          )
        )
          throw new Fault("github_org_repo_creation_denied", 403);
        throw new Fault("github_repo_access_denied", 403);
      }
      if (response.status === 404)
        throw new Fault("github_repo_access_denied", 403);
      if (response.status === 422) {
        const error = z
          .object({
            message: z.string().optional(),
            errors: z
              .array(
                z.object({
                  message: z.string().optional(),
                  field: z.string().optional(),
                  code: z.string().optional(),
                }),
              )
              .optional(),
          })
          .safeParse(await response.json().catch(() => null));
        const combined = error.success
          ? [
              error.data.message ?? "",
              ...(error.data.errors?.map((e) => e.message ?? "") ?? []),
            ].join(" ")
          : "";
        if (/already exists/i.test(combined))
          throw new Fault("github_repo_already_exists", 409);
        if (
          input.ownerType === "organization" &&
          /not allowed to create|cannot create|visibility|member privileges/i.test(
            combined,
          )
        )
          throw new Fault("github_org_repo_creation_denied", 403);
        throw new Fault("github_repo_rejected", 409);
      }
      if (response.status === 400) throw new Fault("github_repo_rejected", 409);
      requireThat(response.status === 201, "github_repo_outcome_unknown", 409);
      const repo = repositorySchema.parse(await response.json());
      const [createdOwner] = repo.full_name.split("/");
      requireThat(
        createdOwner?.toLowerCase() === owner.toLowerCase(),
        "github_repo_outcome_unknown",
        409,
      );
      return {
        repository: repo,
        url: `https://github.com/${repo.full_name}`,
      };
    } catch (error) {
      if (error instanceof Fault) throw error;
      throw new Fault("github_repo_outcome_unknown", 409);
    }
  }
  async createIssue(
    token: string,
    repository: string,
    title: string,
    body: string,
  ) {
    // No redirects or retries: an ambiguous POST must never be replayed.
    try {
      const response = await this.transport(
        `https://api.github.com/repos/${repository}/issues`,
        {
          method: "POST",
          headers: {
            accept: "application/vnd.github+json",
            "content-type": "application/json",
            "X-GitHub-Api-Version": "2026-03-10",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ title, body }),
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        },
      );
      if ([401, 403, 404].includes(response.status))
        throw new Fault("github_issue_access_denied", 403);
      if (response.status === 410)
        throw new Fault("github_issues_disabled", 409);
      if ([400, 422, 429].includes(response.status))
        throw new Fault("github_issue_rejected", 409);
      requireThat(response.status === 201, "github_issue_outcome_unknown", 409);
      const result = z
        .object({ number: z.number().int().positive() })
        .parse(await response.json());
      return {
        number: result.number,
        url: `https://github.com/${repository}/issues/${result.number}`,
      };
    } catch (error) {
      if (error instanceof Fault) throw error;
      throw new Fault("github_issue_outcome_unknown", 409);
    }
  }
}

export function configuredGitHubApp(config: Config) {
  if (
    !config.GITHUB_APP_ID ||
    !config.GITHUB_APP_CLIENT_ID ||
    !config.GITHUB_APP_CLIENT_SECRET ||
    !config.GITHUB_APP_PRIVATE_KEY ||
    !config.GITHUB_APP_SLUG
  )
    return undefined;
  return new GitHubApp({
    id: config.GITHUB_APP_ID,
    clientId: config.GITHUB_APP_CLIENT_ID,
    clientSecret: config.GITHUB_APP_CLIENT_SECRET,
    privateKey: config.GITHUB_APP_PRIVATE_KEY,
    slug: config.GITHUB_APP_SLUG,
  });
}
