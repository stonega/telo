import {
  type RepositorySources,
  type Run,
  requireThat,
  type Workspace,
} from "../domain.ts";
import { githubRepositoryScopeCurrent } from "./config.ts";
import { selectableRepositories } from "./repository-context.ts";
import { repositoryAccess } from "./user-access.ts";

export function repositorySourcesAllowed(
  w: Workspace,
  actor: string,
  scope: RepositorySources,
  allowUnconfirmed = false,
) {
  return (
    githubRepositoryScopeCurrent(
      w.github,
      scope.revision,
      scope.repositoryIds,
    ) &&
    scope.repositoryIds.every(
      (id) =>
        w.github?.repositories.some((r) => r.id === id) &&
        repositoryAccess(w, actor, id, false, allowUnconfirmed),
    )
  );
}

/**
 * With `allowUnconfirmed`, a transient GitHub sync failure or an overdue
 * refresh does not count as revocation. Use it only to decide whether a saved
 * workflow must be suspended; dispatch and reads use the strict default.
 */
export function workflowRepositoriesAllowed(
  w: Workspace,
  actor: string,
  chatId: string,
  scope: RepositorySources,
  allowUnconfirmed = false,
) {
  if (!repositorySourcesAllowed(w, actor, scope, allowUnconfirmed))
    return false;
  if (chatId === actor) return true;
  const chat = w.chats.find((c) => c.id === chatId);
  if (!chat?.active) return false;
  if (
    chat.repository &&
    !groupSourcesAllowed(w, actor, chatId, scope, allowUnconfirmed)
  )
    return false;
  return (
    scope.repositoryIds.every(
      (id) =>
        w.github?.repositories.find((r) => r.id === id)?.private === false,
    ) ||
    w.members.some((m) => m.id === actor && m.active && m.role !== "member")
  );
}

function groupSourcesAllowed(
  w: Workspace,
  actor: string,
  chatId: string,
  scope: RepositorySources,
  allowUnconfirmed = false,
) {
  const ids = new Set(
    selectableRepositories(w, actor, chatId, allowUnconfirmed).map((r) => r.id),
  );
  return scope.repositoryIds.every((id) => ids.has(id));
}

export function githubReadAllowed(w: Workspace, r: Run, scope = r.githubRead) {
  if (!scope) return true;
  if (!repositorySourcesAllowed(w, r.actor, scope)) return false;
  if (r.chatId === r.actor) return true;
  const chat = w.chats.find((c) => c.id === r.chatId);
  if (!chat?.active) return false;
  if (chat.repository) {
    if (!groupSourcesAllowed(w, r.actor, r.chatId, scope)) return false;
    if (!r.workflowId) return true;
  }
  if (
    scope.repositoryIds.every(
      (id) =>
        w.github?.repositories.find((repo) => repo.id === id)?.private ===
        false,
    )
  )
    return true;
  const workflow = w.workflows.find((f) => f.id === r.workflowId);
  return (
    !!workflow &&
    workflow.status === "active" &&
    workflow.version === r.workflowVersion &&
    !!workflow.spec.github &&
    scope.repositoryIds.every((id) =>
      workflow.spec.github?.repositoryIds.includes(id),
    ) &&
    workflowRepositoriesAllowed(w, r.actor, r.chatId, workflow.spec.github)
  );
}

// A follow-up can quote another answer without calling GitHub itself. Walk those
// dependencies too, including answers created before permissions changed. Keep the
// cache local to one workspace snapshot and one reader.
export function createRepositoryReadChecker(
  w: Workspace,
  reader?: string,
  origins = new Map(w.runs.map((r) => [r.id, r])),
) {
  const cache = new Map<string, boolean>();
  const checkOrigin = (id: string): boolean => {
    const origin = origins.get(id);
    return !!origin && check(origin);
  };
  const check = (run: Run): boolean => {
    const cached = cache.get(run.id);
    if (cached !== undefined) return cached;
    // Reject cycles instead of treating an incomplete check as authorization.
    cache.set(run.id, false);
    const actor = reader ?? run.actor;
    if (
      !githubReadAllowed(w, run) ||
      (run.githubRead &&
        actor !== run.actor &&
        !repositorySourcesAllowed(w, actor, run.githubRead)) ||
      (run.repository &&
        (run.repository.installationId !== w.github?.installationId ||
          !repositoryAccess(w, actor, run.repository.id))) ||
      run.handoffRead?.repositoryIds.some(
        (id) => !repositoryAccess(w, actor, id),
      ) ||
      run.handoffRead?.runIds?.some((id) => !checkOrigin(id)) ||
      run.sources.some(
        (s) => s.role === "assistant" && s.runId && !checkOrigin(s.runId),
      )
    )
      return false;
    cache.set(run.id, true);
    return true;
  };
  return check;
}

export function recordRepositoryRead(
  w: Workspace,
  r: Run,
  repositoryId: number,
  revision: number,
) {
  if (r.workflowId) {
    const workflow = w.workflows.find((f) => f.id === r.workflowId);
    requireThat(
      workflow?.spec.github?.repositoryIds.includes(repositoryId),
      "github_workflow_source_denied",
      403,
    );
  }
  const scope = {
    revision,
    repositoryIds: [
      ...new Set([...(r.githubRead?.repositoryIds ?? []), repositoryId]),
    ],
  };
  requireThat(
    githubReadAllowed(w, r, scope),
    "github_metadata_scope_denied",
    403,
  );
  r.githubRead = scope;
}
