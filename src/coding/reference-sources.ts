import { z } from "zod";
import {
  Fault,
  type GroupRepository,
  groupTargets,
  requireThat,
  type Workspace,
} from "../domain.ts";
import type { GitHubApp } from "../github/app.ts";
import { githubConnectionRevision } from "../github/config.ts";
import {
  namedPublicRepository,
  PublicGitHubRepositories,
  publicRepositoryMentioned,
  publicRepositoryName,
} from "../github/public-repositories.ts";
import {
  authorizeVerifiedRepository,
  githubAccessPending,
} from "../github/user-access.ts";
import { branchName } from "./config.ts";
import type { DevelopmentInput, DevelopmentTask } from "./development.ts";

export const referenceSource = z
  .object({
    repositoryId: z.number().int().positive(),
    repository: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
    // Zero is reserved for credential-free public snapshots.
    installationId: z.number().int().nonnegative(),
    connectionRevision: z.number().int().nonnegative(),
    repositoryRevision: z.number().int().nonnegative(),
    ref: branchName,
    sha: z.string().regex(/^[0-9a-f]{40}$/),
    revision: z.number().int().positive(),
  })
  .refine(
    (source) =>
      source.installationId > 0 ||
      (source.connectionRevision === 0 &&
        source.repositoryRevision === 0 &&
        publicRepositoryName.safeParse(source.repository).success),
  );
export type ReferenceSource = z.infer<typeof referenceSource>;
export const hasInstalledReferences = (sources: ReferenceSource[] = []) =>
  sources.some((source) => source.installationId > 0);

export async function referenceReadToken(
  app: GitHubApp,
  installationId: number,
  sources: ReferenceSource[] = [],
) {
  const ids = sources
    .filter((source) => source.installationId > 0)
    .map((source) => source.repositoryId);
  return ids.length
    ? (await app.installationToken(installationId, ids, "contents")).token
    : undefined;
}

export async function requireCurrentPublicReferences(
  github: PublicGitHubRepositories,
  sources: ReferenceSource[] = [],
) {
  for (const source of sources)
    if (source.installationId === 0)
      await github.current(source.repository, source.repositoryId);
}

export function normalizePublicReferences(values: readonly string[] = []) {
  const names = [...new Set(values.map(namedPublicRepository))];
  requireThat(names.length <= 4, "coding_reference_source_limit", 409);
  return names;
}
export const referencePath = (
  source: Pick<ReferenceSource, "repositoryId">,
  root = "/task",
) => `${root}/references/${source.repositoryId}`;

export function checkReferenceSources(
  w: Workspace,
  task: DevelopmentTask,
  actors: string[],
) {
  for (const source of task.referenceSources ?? []) {
    if (source.installationId === 0) continue;
    const repository = w.github?.repositories.find(
      (r) => r.id === source.repositoryId,
    );
    requireThat(
      w.github?.installationId === source.installationId &&
        githubConnectionRevision(w.github) === source.connectionRevision &&
        (w.github.repositoryRevisions?.[source.repositoryId] ?? 0) ===
          source.repositoryRevision &&
        repository?.full_name === source.repository &&
        referenceAllowed(
          task.groupRepository ?? task.chatId !== task.actor,
          repository,
        ) &&
        !repository.archived &&
        !repository.disabled,
      "coding_reference_source_changed",
      409,
    );
    for (const actor of actors)
      authorizeVerifiedRepository(w, actor, source.repositoryId);
  }
}

function mentions(text: string, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w./-])${escaped}(?![\\w./-])`, "i").test(text);
}

function linksRepository(text: string, repository: string) {
  const escaped = repository.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `https://github\\.com/${escaped}(?:\\.git)?(?=[/?#\\s)>]|$)`,
    "i",
  ).test(text);
}

export interface ReferenceContextSource {
  id: string;
  author: string;
  text: string;
}

function referenceAllowed(
  group: boolean | GroupRepository,
  repo: { id: number; private?: boolean },
) {
  if (!group) return true;
  if (group === true) return repo.private === false;
  return groupTargets(group).some(
    (t) => t.repositoryId === repo.id && (t.private ?? false) === repo.private,
  );
}

export function normalizeReferenceRepositoryIds(
  w: Workspace,
  targetRepositoryId: number,
  actors: string[],
  ids: readonly number[] = [],
  groupBound: boolean | GroupRepository = false,
) {
  const unique: number[] = [];
  for (const id of ids) {
    requireThat(
      Number.isInteger(id) && id > 0,
      "coding_reference_source_unavailable",
      409,
    );
    if (id === targetRepositoryId || unique.includes(id)) continue;
    unique.push(id);
  }
  requireThat(unique.length <= 4, "coding_reference_source_limit", 409);
  const repositories = w.github?.repositories ?? [];
  for (const id of unique) {
    const repository = repositories.find((r) => r.id === id);
    requireThat(
      repository &&
        !repository.archived &&
        !repository.disabled &&
        referenceAllowed(groupBound, repository),
      "coding_reference_source_unavailable",
      409,
    );
    for (const actor of new Set(actors))
      authorizeVerifiedRepository(w, actor, repository.id);
  }
  return unique;
}

/** Only authenticated task inputs, contributor context, or explicitly validated IDs can select an additional readable repository. */
export function requestedReferences(
  w: Workspace,
  task: DevelopmentTask,
  inputs: DevelopmentInput[],
  contextSources: readonly ReferenceContextSource[] = [],
) {
  const repositories = w.github?.repositories ?? [];
  const contributors = referenceContributors(task, inputs);
  const groupBound = task.groupRepository ?? task.chatId !== task.actor;
  const text = referenceTexts(contributors, inputs, contextSources, true).join(
    "\n",
  );
  const explicitIds = normalizeReferenceRepositoryIds(
    w,
    task.payload.repositoryId,
    contributors,
    task.requestedReferenceRepositoryIds ?? [],
    groupBound,
  );
  const explicit = explicitIds.map((id) => {
    const repository = repositories.find((r) => r.id === id);
    requireThat(repository, "coding_reference_source_unavailable", 409);
    return repository;
  });
  const mentioned = repositories.filter((repository) => {
    if (repository.id === task.payload.repositoryId) return false;
    if (explicitIds.includes(repository.id)) return false;
    if (!referenceAllowed(groupBound, repository)) return false;
    const name = repository.full_name.split("/")[1] ?? "";
    return (
      mentions(text, repository.full_name) ||
      linksRepository(text, repository.full_name) ||
      (repositories.filter(
        (r) => r.full_name.split("/")[1]?.toLowerCase() === name.toLowerCase(),
      ).length === 1 &&
        mentions(text, name))
    );
  });
  const requested = [...explicit, ...mentioned];
  requireThat(requested.length <= 4, "coding_reference_source_limit", 409);
  for (const repository of requested) {
    requireThat(
      !repository.archived &&
        !repository.disabled &&
        referenceAllowed(groupBound, repository),
      "coding_reference_source_unavailable",
      409,
    );
    for (const actor of contributors)
      authorizeVerifiedRepository(w, actor, repository.id);
  }
  return requested;
}

function referenceContributors(
  task: DevelopmentTask,
  inputs: DevelopmentInput[],
) {
  return [...new Set([task.actor, ...inputs.map((input) => input.actor)])];
}

function referenceTexts(
  contributors: string[],
  inputs: DevelopmentInput[],
  contextSources: readonly ReferenceContextSource[],
  includeGitHubInputs = false,
) {
  return [
    ...inputs
      .filter((input) => includeGitHubInputs || !input.github)
      .map((input) => input.text),
    ...contextSources
      .filter(
        (source) =>
          /^[1-9]\d{0,15}$/.test(source.author) &&
          contributors.includes(source.author),
      )
      .map((source) => source.text),
  ];
}

export async function pinReferenceSources(
  w: Workspace,
  task: DevelopmentTask,
  inputs: DevelopmentInput[],
  app: GitHubApp,
  contextSources: readonly ReferenceContextSource[] = [],
  github = new PublicGitHubRepositories(),
) {
  const requested = requestedReferences(w, task, inputs, contextSources);
  const texts = referenceTexts(
    referenceContributors(task, inputs),
    inputs,
    contextSources,
  );
  const publicNames = normalizePublicReferences(
    task.requestedPublicReferenceRepositories,
  );
  for (const name of publicNames)
    requireThat(
      texts.some((text) => publicRepositoryMentioned(text, name)),
      "coding_public_repository_unverified",
      409,
    );
  const external = publicNames.filter(
    (name) =>
      !w.github?.repositories.some(
        (repo) => repo.full_name.toLowerCase() === name,
      ),
  );
  for (const name of publicNames.filter((name) => !external.includes(name)))
    requireThat(
      name === task.payload.repository.toLowerCase() ||
        requested.some(
          (repository) => repository.full_name.toLowerCase() === name,
        ),
      "coding_reference_source_unavailable",
      409,
    );
  requireThat(
    requested.length + external.length <= 4,
    "coding_reference_source_limit",
    409,
  );
  if (!requested.length && !external.length) return [];
  requireThat(w.github?.installationId, "github_repository_not_connected", 409);
  const retained = new Map(
    (task.referenceSources ?? [])
      .filter(
        (source) =>
          task.phase !== "intake" || source.revision === task.revision,
      )
      .filter((source) => source.installationId > 0)
      .map((source) => [source.repositoryId, source]),
  );
  const missing = requested.filter(
    (repository) => !retained.has(repository.id),
  );
  const token = missing.length
    ? (
        await app.installationToken(
          w.github.installationId,
          missing.map((repo) => repo.id),
          "contents",
        )
      ).token
    : undefined;
  const sources: ReferenceSource[] = [];
  for (const repository of requested) {
    const prior = retained.get(repository.id);
    if (prior) {
      sources.push(prior);
      continue;
    }
    let ref: string;
    let commit: { sha: string };
    try {
      requireThat(token, "coding_reference_source_unavailable", 409);
      ref = branchName.parse(repository.default_branch);
      commit = z
        .object({ sha: referenceSource.shape.sha })
        .parse(
          await app.skillResource(
            token,
            repository.full_name,
            `commits/${encodeURIComponent(ref)}`,
          ),
        );
    } catch (error) {
      if (githubAccessPending(error)) throw error;
      throw new Fault("coding_reference_source_unavailable", 409);
    }
    sources.push({
      repositoryId: repository.id,
      repository: repository.full_name,
      installationId: w.github.installationId,
      connectionRevision: githubConnectionRevision(w.github),
      repositoryRevision: w.github.repositoryRevisions?.[repository.id] ?? 0,
      ref,
      sha: commit.sha,
      revision: task.revision,
    });
  }
  for (const name of external) {
    const prior = task.referenceSources?.find(
      (source) =>
        source.installationId === 0 &&
        source.repository.toLowerCase() === name &&
        (task.phase !== "intake" || source.revision === task.revision),
    );
    if (prior) {
      await github.current(prior.repository, prior.repositoryId);
      sources.push(prior);
    } else {
      const pin = await github.pin(name);
      requireThat(
        pin.repositoryId !== task.payload.repositoryId &&
          !sources.some((source) => source.repositoryId === pin.repositoryId),
        "coding_public_repository_unavailable",
        409,
      );
      sources.push(
        referenceSource.parse({
          ...pin,
          installationId: 0,
          connectionRevision: 0,
          repositoryRevision: 0,
          revision: task.revision,
        }),
      );
    }
  }
  return sources;
}
