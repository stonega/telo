import {
  type GroupRepository,
  groupTargets,
  requireThat,
  type Workspace,
} from "../domain.ts";
import { githubConnectionRevision } from "../github/config.ts";
import { fingerprint } from "../setup/credentials.ts";
import { validateInstruction } from "./instruction.ts";

export function groupRepositories(w: Workspace) {
  return w.github?.installationId
    ? w.github.repositories.filter(
        (r) => typeof r.private === "boolean" && !r.archived && !r.disabled,
      )
    : [];
}

export function groupRepositoryCurrent(
  w: Workspace,
  chatId: string,
  binding: GroupRepository,
  botId = binding.botId,
) {
  const chat = w.chats.find((c) => c.id === chatId && c.active);
  const repositories = new Map(groupRepositories(w).map((r) => [r.id, r]));
  return (
    !w.deletion &&
    !!chat &&
    chat.repositoryRevision === binding.revision &&
    binding.botId === botId &&
    w.github?.installationId === binding.installationId &&
    githubConnectionRevision(w.github) === binding.connectionRevision &&
    groupTargets(binding).every((target) => {
      const repo = repositories.get(target.repositoryId);
      return (
        repo?.full_name === target.full_name &&
        repo.private === (target.private ?? false) &&
        (w.github?.repositoryRevisions?.[target.repositoryId] ?? 0) ===
          target.repositoryRevision
      );
    })
  );
}

/** Absence is also a snapshot: binding a formerly unbound group fences old work. */
export function groupRepositoryAllowed(
  w: Workspace,
  chatId: string,
  snapshot?: GroupRepository,
  botId?: string,
  revision = snapshot?.revision ?? 0,
  requireCurrent = true,
) {
  const chat = w.chats.find((c) => c.id === chatId);
  if ((chat?.repositoryRevision ?? 0) !== revision) return false;
  const current = chat?.repository;
  return snapshot
    ? !!current &&
        fingerprint(current) === fingerprint(snapshot) &&
        (!requireCurrent || groupRepositoryCurrent(w, chatId, current, botId))
    : !current;
}

export function requireGroupRepositoryTarget(
  w: Workspace,
  chatId: string,
  botId: string,
  repositoryId: number,
  snapshot?: GroupRepository,
  revision = snapshot?.revision ?? 0,
) {
  requireThat(
    groupRepositoryAllowed(w, chatId, snapshot, botId, revision),
    "group_repository_changed",
    409,
  );
  requireThat(
    !snapshot ||
      groupTargets(snapshot).some((t) => t.repositoryId === repositoryId),
    "group_repository_target_mismatch",
    403,
  );
}

export function saveGroupRepository(
  w: Workspace,
  chatId: string,
  actor: string,
  botId: string,
  revision: number,
  repositoryIds: number[] | number | null | undefined,
  options: {
    delegateAdmins?: boolean;
    groupRule?: string;
  } = {},
) {
  requireThat(
    !w.deletion &&
      (actor === w.operatorId ||
        w.members.some(
          (m) => m.id === actor && m.active && m.role !== "member",
        )),
    "access_denied",
    403,
  );
  const chat = w.chats.find((c) => c.id === chatId);
  requireThat(chat, "not_found", 404);
  requireThat(
    (chat.repositoryRevision ?? 0) === revision,
    "version_conflict",
    409,
  );
  const ids = Array.isArray(repositoryIds)
    ? [...repositoryIds].sort((a, b) => a - b)
    : repositoryIds == null
      ? []
      : [repositoryIds];
  const unique = new Set(ids);
  requireThat(unique.size === ids.length, "invalid_request");
  const repositories = new Map(groupRepositories(w).map((r) => [r.id, r]));
  const targets = ids.map((id) => {
    const repo = repositories.get(id);
    requireThat(chat.active && repo, "group_repository_unavailable", 409);
    return {
      repositoryId: id,
      full_name: repo.full_name,
      private: repo.private,
      repositoryRevision: w.github?.repositoryRevisions?.[id] ?? 0,
    };
  });
  const body = options.groupRule?.trim() ?? chat.groupRule?.body ?? "";
  const delegate = options.delegateAdmins ?? !!chat.delegateAdmins;
  if (body) validateInstruction(body);
  requireThat(
    body.length <= 2000 && (chat.active || (!delegate && !body)),
    "invalid_request",
  );
  const saved = chat.repository ? groupTargets(chat.repository) : [];
  const bindingChanged =
    repositoryIds !== undefined &&
    (saved.length !== ids.length ||
      saved.some((r) => !unique.has(r.repositoryId)) ||
      (chat.repository &&
        !groupRepositoryCurrent(w, chatId, chat.repository, botId)));
  if (
    !bindingChanged &&
    delegate === !!chat.delegateAdmins &&
    body === (chat.groupRule?.body ?? "")
  )
    return false;
  chat.delegateAdmins = delegate || undefined;
  if (body !== (chat.groupRule?.body ?? ""))
    chat.groupRule = body
      ? { body, author: actor, at: new Date().toISOString() }
      : undefined;
  chat.repositoryRevision = revision + 1;
  if (!bindingChanged) {
    // An instruction edit must not clear or renew an unavailable binding.
    if (chat.repository) chat.repository.revision = chat.repositoryRevision;
    return true;
  }
  chat.repository =
    targets.length && w.github?.installationId
      ? {
          revision: chat.repositoryRevision,
          botId,
          installationId: w.github.installationId,
          connectionRevision: githubConnectionRevision(w.github),
          repositories: targets,
          savedBy: actor,
          savedAt: new Date().toISOString(),
        }
      : undefined;
  // Old personal menus cannot change or reintroduce a conflicting target.
  w.repositorySelections = w.repositorySelections?.filter(
    (s) => s.chatId !== chatId,
  );
  for (const delivery of w.deliveries)
    if (delivery.chatId === chatId && delivery.repositoryMenu) {
      delivery.repositoryMenu.consumed = true;
      if (delivery.state === "pending") delivery.state = "cancelled";
    }
  return true;
}
