import { expect, test } from "bun:test";
import { buildContext } from "../../src/agent/context.ts";
import {
  recordRepositoryRead,
  workflowRepositoriesAllowed,
} from "../../src/github/metadata-policy.ts";
import {
  groupRequestTarget,
  requireRunRepository,
  selectedRepository,
} from "../../src/github/repository-context.ts";
import {
  applyExtractedSkill,
  saveDirectSkill,
} from "../../src/skills/extractor.ts";
import {
  repositoryMenu,
  selectRepository,
} from "../../src/telegram/repositories.ts";
import { updateSchema } from "../../src/telegram/router.ts";
import {
  groupRepositories,
  groupRepositoryAllowed,
  requireGroupRepositoryTarget,
  saveGroupRepository,
} from "../../src/workspaces/group-repository.ts";
import { runAllowed } from "../../src/workspaces/policy.ts";
import { createRun } from "../../src/workspaces/service.ts";
import { grantGitHubAccess, workspace } from "../fixtures.ts";

function fixture() {
  const w = workspace();
  w.github = {
    revision: 1,
    installationId: 7,
    repositories: [
      { id: 1, full_name: "example/product", private: false },
      { id: 2, full_name: "example/other", private: false },
      { id: 3, full_name: "example/private", private: true },
      { id: 4, full_name: "example/archived", private: false, archived: true },
      { id: 5, full_name: "example/unknown" },
    ],
  };
  return w;
}
const chatId = "-100100";
function present<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing fixture value");
  return value;
}

test("group binding is administrator-owned, revision checked and accepts active repositories", () => {
  const w = fixture();
  expect(groupRepositories(w).map((r) => r.id)).toEqual([1, 2, 3]);
  expect(() => saveGroupRepository(w, chatId, "202", "999", 0, 1)).toThrow(
    "access_denied",
  );
  for (const id of [4, 5, 999])
    expect(() => saveGroupRepository(w, chatId, "101", "999", 0, id)).toThrow(
      "group_repository_unavailable",
    );
  saveGroupRepository(w, chatId, "303", "999", 0, 1);
  expect(w.chats[0]?.repository).toMatchObject({
    repositories: [{ repositoryId: 1 }],
    revision: 1,
    savedBy: "303",
  });
  expect(() => saveGroupRepository(w, chatId, "101", "999", 0, 2)).toThrow(
    "version_conflict",
  );
  expect(() =>
    saveGroupRepository(w, "-200", w.operatorId, "999", 0, 1),
  ).toThrow("not_found");
  expect(saveGroupRepository(w, chatId, "101", "999", 1, 1)).toBe(false);
  expect(w.chats[0]?.repositoryRevision).toBe(1);
});

test("all people and topics inherit one target over personal selections without changing private context", () => {
  const w = fixture();
  saveGroupRepository(w, chatId, "101", "999", 0, 1);
  w.repositorySelections = [
    {
      actor: "202",
      chatId,
      topicId: 40,
      botId: "999",
      installationId: 7,
      repositoryId: 2,
      at: new Date().toISOString(),
    },
    {
      actor: "202",
      chatId: "202",
      topicId: 40,
      botId: "999",
      installationId: 7,
      repositoryId: 2,
      at: new Date().toISOString(),
    },
  ];
  for (const actor of ["101", "202", "303"])
    for (const topic of [0, 1, 40, 900]) {
      expect(selectedRepository(w, actor, chatId, topic, "999")?.id).toBe(1);
      const run = createRun(w, actor, "Fix the bug", chatId, topic, "fixture", {
        botId: "999",
        replyTo: topic + Number(actor),
      });
      expect(run.repository?.id).toBe(1);
      expect(runAllowed(w, run)).toBe(true);
      expect(buildContext(w, run).metadata.groupRepository).toMatchObject({
        repositoryId: 1,
        available: true,
      });
    }
  expect(selectedRepository(w, "202", "202", 40, "999")?.id).toBe(2);
  expect(selectedRepository(w, "202", chatId, 40, "other-bot")).toBeUndefined();
  expect(selectedRepository(w, "404", chatId, 40, "999")).toBeUndefined();
});

test("target changes, removal and restoration fence old work without a personal fallback", () => {
  const w = fixture();
  const unbound = createRun(w, "101", "Fix it", chatId, 1, "fixture", {
    botId: "999",
    replyTo: 1,
  });
  saveGroupRepository(w, chatId, "101", "999", 0, 1);
  const run = createRun(w, "101", "Fix it", chatId, 1, "fixture", {
    botId: "999",
    replyTo: 2,
  });
  expect(() =>
    requireGroupRepositoryTarget(w, chatId, "999", 2, run.groupRepository),
  ).toThrow("group_repository_target_mismatch");
  const binding = structuredClone(run.groupRepository);
  present(present(w.github).repositories[0]).private = true;
  expect(runAllowed(w, run)).toBe(false);
  expect(selectedRepository(w, "101", chatId, 1, "999")).toBeUndefined();
  present(present(w.github).repositories[0]).private = false;
  present(w.github).repositoryRevisions = { "1": 2 };
  expect(groupRepositoryAllowed(w, chatId, binding)).toBe(false);
  saveGroupRepository(w, chatId, "101", "999", 1, null);
  expect(runAllowed(w, unbound)).toBe(false);
  expect(runAllowed(w, run)).toBe(false);
  saveGroupRepository(w, chatId, "101", "999", 2, 1);
  expect(runAllowed(w, run)).toBe(false);
  expect(() =>
    requireGroupRepositoryTarget(w, chatId, "999", 1, binding),
  ).toThrow("group_repository_changed");
  const other = fixture();
  expect(groupRepositoryAllowed(other, chatId, binding)).toBe(false);
});

test("group repository menu explains binding and old selection callbacks cannot change it", () => {
  const w = fixture();
  const request = updateSchema.parse({
    update_id: 1,
    message: {
      message_id: 1,
      date: 1,
      from: { id: 101, is_bot: false },
      chat: { id: Number(chatId), type: "supergroup" },
      text: "/repos",
      message_thread_id: 4,
    },
  });
  repositoryMenu(w, request, present(request.message), "999", "");
  const original = present(w.deliveries[0]);
  original.state = "sent";
  original.remoteId = 20;
  saveGroupRepository(w, chatId, "101", "999", 0, 1);
  const callback = updateSchema.parse({
    update_id: 2,
    callback_query: {
      id: "old",
      from: { id: 101, is_bot: false },
      data: "repo:1:2",
      message: {
        message_id: 20,
        date: 1,
        from: { id: 999, is_bot: true },
        chat: { id: Number(chatId), type: "supergroup" },
        message_thread_id: 4,
      },
    },
  });
  expect(() => selectRepository(w, callback, "999")).toThrow(
    "group_repository_managed",
  );
  repositoryMenu(
    w,
    { ...request, update_id: 3 },
    present(request.message),
    "999",
    "",
  );
  expect(w.deliveries.at(-1)?.buttons).toBeUndefined();
  expect(w.deliveries.at(-1)?.text).toContain("example/product");
  expect(w.chats[0]?.repository).toMatchObject({
    repositories: [{ repositoryId: 1 }],
  });
});

test("an unavailable optional repository blocks coding but permits a new greeting with truthful context", () => {
  const w = fixture();
  saveGroupRepository(w, chatId, "101", "999", 0, 1);
  present(present(w.github).repositories[0]).disabled = true;
  const run = createRun(w, "101", "Hello", chatId, 1, "fixture", {
    botId: "999",
    replyTo: 55,
  });
  expect(run.repository).toBeUndefined();
  expect(runAllowed(w, run)).toBe(true);
  expect(buildContext(w, run).metadata.groupRepository).toMatchObject({
    available: false,
  });
  expect(() =>
    requireGroupRepositoryTarget(w, chatId, "999", 1, run.groupRepository),
  ).toThrow("group_repository_changed");
  saveGroupRepository(w, chatId, "101", "999", 1, null);
  expect(runAllowed(w, run)).toBe(false);
});

test("multi-repository routing selects one authorized target and fences every saved repository", () => {
  const w = fixture();
  const github = present(w.github);
  github.repositories.push({
    id: 6,
    full_name: "example/unbound",
    private: false,
  });
  for (const ids of [[1], [2, 2], [4], [5], [404]]) {
    expect(() =>
      saveGroupRepository(w, chatId, "303", "999", 0, [1, ...ids]),
    ).toThrow();
  }
  expect(w.chats[0]?.repository).toBeUndefined();
  const options = {
    groupRule: "Reply in French.",
  };
  expect(saveGroupRepository(w, chatId, "303", "999", 0, [2, 1], options)).toBe(
    true,
  );
  expect(saveGroupRepository(w, chatId, "303", "999", 1, [1, 2], options)).toBe(
    false,
  );
  const ask = (task: string) =>
    createRun(w, "202", task, chatId, 42, "fixture", { botId: "999" });
  const run = ask("File an issue in Example/Other");
  expect(run.repository?.id).toBe(2);
  expect(ask("fix other").repository?.id).toBe(2);
  const binding = present(run.groupRepository);
  expect(groupRequestTarget(binding, "keep going", 2)).toBe(2);
  expect(groupRequestTarget(binding, "switch to example/product", 2)).toBe(1);
  expect(
    groupRequestTarget(binding, "switch to example/private", 2),
  ).toBeUndefined();
  expect(ask("fix example/other.").repository?.id).toBe(2);
  expect(
    ask("看看 https://github.com/example/other/issues/35").repository?.id,
  ).toBe(2);
  expect(
    createRun(
      w,
      "202",
      "Evidence from example/product",
      chatId,
      42,
      "fixture",
      { botId: "999", continuationRepositoryId: 2 },
    ).repository?.id,
  ).toBe(2);
  expect(ask("fix the bug").repository).toBeUndefined();
  expect(
    buildContext(w, ask("hello")).metadata.groupRepository?.available,
  ).toBe(true);
  expect(
    buildContext(w, run).metadata.groupRepository?.repositories?.map(
      (r) => r.id,
    ),
  ).toEqual([1, 2]);
  for (const task of [
    "fix it",
    "example/other and example/product",
    "example/unbound",
    "https://github.com/example/unbound",
    "example/private",
  ]) {
    const ambiguous = ask(task);
    expect(ambiguous.repository).toBeUndefined();
    expect(() => requireRunRepository(w, ambiguous, 1)).toThrow(
      "group_repository_target_mismatch",
    );
  }
  expect(() => requireRunRepository(w, run, 1)).toThrow(
    "group_repository_target_mismatch",
  );
  expect(() => requireRunRepository(w, run, 2)).not.toThrow();
  for (const id of [3, 6]) {
    expect(() => recordRepositoryRead(w, run, id, 1)).toThrow(
      "github_metadata_scope_denied",
    );
    expect(
      workflowRepositoriesAllowed(w, "303", chatId, {
        revision: 1,
        repositoryIds: [id],
      }),
    ).toBe(false);
  }
  recordRepositoryRead(w, run, 1, 1);
  expect(runAllowed(w, run)).toBe(true);
  github.repositoryRevisions = { "2": 1 };
  expect(runAllowed(w, run)).toBe(false);
  expect(selectedRepository(w, "202", chatId, 0, "999")).toBeUndefined();
});

test("ordinary members cannot publish global skills directly or by automatic extraction and slug collisions", () => {
  const w = fixture();
  saveGroupRepository(w, chatId, "101", "999", 0, 1);
  const member = createRun(w, "202", "Save", chatId, 0, "fixture", {
    botId: "999",
  });
  const skill = {
    slug: "weekly-habit",
    name: "Weekly habit",
    description: "Organize the report.",
    body: "Start with a summary and use short paragraphs for each section.",
  };
  expect(() => saveDirectSkill(w, member, skill)).toThrow("access_denied");
  expect(
    applyExtractedSkill(
      w,
      {
        action: "create",
        confidence: "high",
        rationale: "Repeated report convention",
        skill: {
          ...skill,
          scope: { kind: "global" },
          audience: "chat",
          tools: [],
        },
      },
      { sourceKind: "conversation", actor: "202", sourceId: member.id },
    ),
  ).toMatchObject({
    outcome: "skipped",
    reason: "global_skill_admin_required",
  });
  const admin = createRun(w, "303", "Save", "303", 0, "fixture");
  saveDirectSkill(w, admin, skill);
  expect(() => saveDirectSkill(w, member, skill)).toThrow("access_denied");
  expect(() =>
    saveDirectSkill(w, member, { ...skill, repositoryId: 1 }),
  ).toThrow("scope_mismatch");
  expect(() =>
    saveDirectSkill(w, member, { ...skill, slug: "external", repositoryId: 2 }),
  ).toThrow("group_repository_target_mismatch");
  expect(
    w.skills.find((s) => s.draft.slug === skill.slug)?.published,
  ).toHaveLength(1);
});

test("group bindings have no 20-repository limit or implicit priority, including duplicate short names", () => {
  const w = fixture();
  const repos = Array.from({ length: 25 }, (_, index) => ({
    id: index + 10,
    full_name: `team${index}/product`,
    private: false,
  }));
  present(w.github).repositories.push(...repos);
  const ids = repos.map((r) => r.id);
  expect(saveGroupRepository(w, chatId, "303", "999", 0, ids)).toBe(true);
  expect(saveGroupRepository(w, chatId, "303", "999", 1, ids.reverse())).toBe(
    false,
  );
  const binding = present(w.chats[0]?.repository);
  expect(groupRequestTarget(binding, "fix product")).toBeUndefined();
  expect(groupRequestTarget(binding, "fix team24/product")).toBe(34);
  present(w.github).repositories.push({
    id: 35,
    full_name: "example/team24",
    private: false,
  });
  saveGroupRepository(w, chatId, "303", "999", 1, [...ids, 35]);
  expect(
    groupRequestTarget(present(w.chats[0]?.repository), "fix team24/product"),
  ).toBe(34);
  expect(groupRequestTarget(binding, "fix this")).toBeUndefined();
});

test("private group repositories require an explicit binding and current requester access", () => {
  const w = fixture();
  grantGitHubAccess(w, ["202"]);
  const ask = (actor: string) =>
    createRun(w, actor, "Investigate example/private", chatId, 5, "fixture", {
      botId: "999",
    });
  expect(() => recordRepositoryRead(w, ask("202"), 3, 1)).toThrow(
    "github_metadata_scope_denied",
  );
  saveGroupRepository(w, chatId, "303", "999", 0, [1, 3]);
  const denied = ask("303");
  expect(denied.repository).toBeUndefined();
  expect(
    buildContext(w, denied).metadata.groupRepository?.repositories?.map(
      (r) => r.id,
    ),
  ).toEqual([1]);
  expect(() => requireRunRepository(w, denied, 3)).toThrow(
    "group_repository_target_mismatch",
  );
  expect(() => recordRepositoryRead(w, denied, 3, 1)).toThrow(
    "github_metadata_scope_denied",
  );
  const run = ask("202");
  expect(run.repository?.id).toBe(3);
  recordRepositoryRead(w, run, 3, 1);
  expect(runAllowed(w, run)).toBe(true);
  // Interactive read access never grants private report publication.
  const scope = { revision: 1, repositoryIds: [3] };
  expect(workflowRepositoriesAllowed(w, "202", chatId, scope)).toBe(false);
  expect(workflowRepositoriesAllowed(w, "303", chatId, scope)).toBe(false);
  grantGitHubAccess(w, ["303"]);
  expect(workflowRepositoriesAllowed(w, "303", chatId, scope)).toBe(true);
  expect(() => requireRunRepository(w, run, 3)).not.toThrow();
  const access = present(w.members.find((m) => m.id === "202")?.github);
  access.status = "disconnected";
  expect(runAllowed(w, run)).toBe(false);
  expect(() => requireRunRepository(w, run, 3)).toThrow(
    "group_repository_target_mismatch",
  );
});

test("group instructions are independent of repository availability and can be cleared", () => {
  const w = fixture();
  saveGroupRepository(w, chatId, "303", "999", 0, [1]);
  const saved = present(w.chats[0]?.repository);
  present(present(w.github).repositories[0]).private = true;
  expect(
    saveGroupRepository(w, chatId, "303", "999", 1, undefined, {
      groupRule: "  Answer briefly. ",
    }),
  ).toBe(true);
  expect(groupRepositoryAllowed(w, chatId, saved)).toBe(false);
  expect(w.chats[0]?.repository).toMatchObject({
    repositories: [{ repositoryId: 1, private: false }],
  });
  expect(w.chats[0]?.groupRule?.body).toBe("Answer briefly.");
  expect(
    saveGroupRepository(w, chatId, "303", "999", 2, undefined, {
      groupRule: "",
    }),
  ).toBe(true);
  expect(w.chats[0]?.groupRule).toBeUndefined();
});

test("legacy single-repository records keep their target but cannot authorize a visibility change", () => {
  const w = fixture();
  const chat = present(w.chats[0]);
  chat.repositoryRevision = 1;
  chat.repository = {
    revision: 1,
    botId: "999",
    installationId: 7,
    connectionRevision: 1,
    repositoryId: 1,
    repositoryRevision: 0,
    full_name: "example/product",
    savedBy: "303",
    savedAt: new Date().toISOString(),
  };
  expect(selectedRepository(w, "202", chatId, 0, "999")?.id).toBe(1);
  expect(saveGroupRepository(w, chatId, "303", "999", 1, [1])).toBe(false);
  present(present(w.github).repositories[0]).private = true;
  grantGitHubAccess(w, ["202"]);
  expect(selectedRepository(w, "202", chatId, 0, "999")).toBeUndefined();
  expect(saveGroupRepository(w, chatId, "303", "999", 1, [1])).toBe(true);
  expect(selectedRepository(w, "202", chatId, 0, "999")?.id).toBe(1);
});
