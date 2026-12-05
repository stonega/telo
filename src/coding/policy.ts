import { requireThat, type Workspace } from "../domain.ts";
import { githubConnectionRevision } from "../github/config.ts";
import type { PublicRepositoryPin } from "../github/public-repositories.ts";
import { authorizeVerifiedRepository } from "../github/user-access.ts";
import { fingerprint } from "../setup/credentials.ts";
import { authorize } from "../workspaces/policy.ts";
import {
  type CodingEngine,
  type CodingPayload,
  codingEngineOf,
  codingInput,
  codingPayload,
} from "./config.ts";

export function publicReadDestination(
  w: Workspace,
  actor: string,
  pin: PublicRepositoryPin,
  text: string,
): CodingPayload {
  authorize(w, actor);
  requireThat(
    !w.settings.paused && w.coding?.settings.enabled,
    "coding_disabled",
    409,
  );
  requireThat(
    w.coding.settings.backend === "podman",
    "coding_local_configuration_required",
    409,
  );
  requireThat(
    w.repositoryTasks?.repositories.find(
      (r) => r.repositoryId === pin.repositoryId,
    )?.investigation !== false,
    "coding_objective_disabled",
    409,
  );
  return codingPayload.parse({
    repositoryId: pin.repositoryId,
    repository: pin.repository,
    title: text.slice(0, 200),
    body: text.slice(0, 2500),
    baseBranch: pin.ref,
    publicReadSha: pin.sha,
    installationId: 0,
    githubRevision: 0,
    configRevision: w.coding.revision,
    backend: "podman",
    engine: "codex",
    authMode: w.coding.settings.authMode ?? "provider_key",
  });
}

export function codingDestination(
  w: Workspace,
  actor: string,
  value: unknown,
  engine: CodingEngine = "codex",
): CodingPayload {
  authorize(w, actor);
  if (engine === "antigravity") {
    requireThat(
      !w.settings.paused && w.antigravity?.settings.enabled,
      "coding_disabled",
      409,
    );
    const input = codingInput.parse(value);
    const repo = w.github?.repositories.find(
      (r) => r.id === input.repositoryId,
    );
    requireThat(
      repo && w.github?.installationId,
      "github_repository_not_connected",
      409,
    );
    authorizeVerifiedRepository(w, actor, input.repositoryId, true);
    requireThat(repo.default_branch, "github_default_branch_unavailable", 409);
    const settings = w.antigravity.settings;
    return codingPayload.parse({
      ...input,
      repository: repo.full_name,
      installationId: w.github.installationId,
      githubRevision: w.github.revision,
      githubScope: {
        connectionRevision: githubConnectionRevision(w.github),
        repositoryRevision: w.github.repositoryRevisions?.[repo.id] ?? 0,
        private: repo.private ?? null,
      },
      configRevision: w.antigravity.revision,
      baseBranch: repo.default_branch,
      backend: "podman",
      engine: "antigravity",
      authMode: settings.authMode ?? "google_oauth",
      ...(settings.model ? { model: settings.model } : {}),
      ...(settings.effort ? { effort: settings.effort } : {}),
      ...(settings.authMode === "gemini_api_key" && settings.baseUrl
        ? { baseUrl: settings.baseUrl }
        : {}),
    });
  }
  requireThat(
    !w.settings.paused && w.coding?.settings.enabled,
    "coding_disabled",
    409,
  );
  requireThat(
    w.coding.settings.backend === "podman",
    "coding_local_configuration_required",
    409,
  );
  const input = codingInput.parse(value);
  const repo = w.github?.repositories.find((r) => r.id === input.repositoryId);
  requireThat(
    repo && w.github?.installationId,
    "github_repository_not_connected",
    409,
  );
  authorizeVerifiedRepository(w, actor, input.repositoryId, true);
  requireThat(repo.default_branch, "github_default_branch_unavailable", 409);
  return codingPayload.parse({
    ...input,
    repository: repo.full_name,
    installationId: w.github.installationId,
    githubRevision: w.github.revision,
    githubScope: {
      connectionRevision: githubConnectionRevision(w.github),
      repositoryRevision: w.github.repositoryRevisions?.[repo.id] ?? 0,
      private: repo.private ?? null,
    },
    configRevision: w.coding.revision,
    baseBranch: repo.default_branch,
    backend: "podman",
    authMode: w.coding.settings.authMode ?? "provider_key",
  });
}
export function checkCodingPayload(
  w: Workspace,
  actor: string,
  payload: CodingPayload,
) {
  if (payload.publicReadSha) {
    const current = publicReadDestination(
      w,
      actor,
      {
        repositoryId: payload.repositoryId,
        repository: payload.repository,
        ref: payload.baseBranch,
        sha: payload.publicReadSha,
      },
      payload.body,
    );
    requireThat(
      fingerprint(current) === fingerprint(payload),
      "coding_configuration_changed",
      409,
    );
    return;
  }
  const engine = codingEngineOf(payload);
  const connection = w.github;
  const scope = payload.githubScope;
  const githubUnchanged = scope
    ? connection &&
      githubConnectionRevision(connection) === scope.connectionRevision &&
      (connection.repositoryRevisions?.[payload.repositoryId] ?? 0) ===
        scope.repositoryRevision
    : connection?.revision === payload.githubRevision;
  const configRevision =
    engine === "antigravity" ? w.antigravity?.revision : w.coding?.revision;
  requireThat(
    configRevision === payload.configRevision && githubUnchanged,
    "coding_configuration_changed",
    409,
  );
  const { repositoryId, title, body } = payload;
  const current = codingDestination(
    w,
    actor,
    { repositoryId, title, body },
    engine,
  );
  if (payload.githubScope) {
    // The current access check above still requires a fresh workspace-wide sync.
    // Only this task's connection and repository generations govern its grant.
    current.githubRevision = payload.githubRevision;
  } else {
    // Historical grants have no scoped snapshot; retain their original boundary.
    delete current.githubScope;
  }
  requireThat(
    fingerprint(current) === fingerprint(payload),
    "coding_configuration_changed",
    409,
  );
}
