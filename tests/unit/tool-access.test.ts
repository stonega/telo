import { expect, test } from "bun:test";
import { buildContext } from "../../src/agent/context.ts";
import { applicationTools } from "../../src/agent/tools.ts";
import type { Store } from "../../src/db/repositories.ts";
import type { Workspace } from "../../src/domain.ts";
import { createRun } from "../../src/workspaces/service.ts";
import { spec, workspace } from "../fixtures.ts";

function interactive(chatId: string, groupRecap = false) {
  const w = workspace();
  const run = createRun(w, "101", "Question", chatId, 0, "gpt-4.1-mini", {
    botId: "21",
    replyTo: 51,
    groupRecap,
  });
  run.status = "running";
  return { w, run };
}

test("private and group discovery keeps the right tools and does not change pinned skills", () => {
  for (const chatId of ["101", "-100100"]) {
    const { w, run } = interactive(chatId);
    const pins = structuredClone(run.skillPins);
    const { system, applicationToolNames: tools } = buildContext(w, run);
    const isPrivate = chatId === "101";
    for (const name of [
      "send_telegram_widget",
      "manage_github_notifications",
      "manage_github_repository_rules",
      "manage_plugin_notifications",
      "query_model_cost",
    ])
      expect(tools.has(name)).toBe(isPrivate);
    for (const name of ["record_discussion", "query_discussions"])
      expect(tools.has(name)).toBe(!isPrivate);
    expect(tools.has("report_watcher_result")).toBe(false);
    expect(tools.has("react_to_message")).toBe(true);
    expect(tools.has("query_chat_history")).toBe(true);
    expect(system.includes("send_telegram_widget")).toBe(isPrivate);
    expect(system).not.toContain("search_tool");
    expect(system).not.toContain("start_development_task");
    expect(system).toContain("read_web");
    expect(run.skillPins).toEqual(pins);
  }
});

test("a recap without a thread does not suggest thread actions", () => {
  const { w, run } = interactive("-100100", true);
  const { system, applicationToolNames } = buildContext(w, run);
  for (const name of [
    "query_chat_history",
    "propose_workflow",
    "manage_memory",
    "react_to_message",
  ]) {
    expect(applicationToolNames.has(name)).toBe(false);
    expect(system).not.toContain(name);
  }
  expect(applicationToolNames.has("read_chat_context")).toBe(true);
});

test("unbound group schedules expose only granted reads and conditional watcher reporting", () => {
  for (const deliveryMode of ["always", "on_condition"] as const) {
    const w = workspace();
    w.workflows.push({
      id: "w",
      version: 1,
      owner: "101",
      status: "active",
      spec: { ...spec(w), skillId: undefined, deliveryMode },
      versions: [],
    });
    const run = createRun(w, "101", "Question", "-100100", 0, "gpt-4.1-mini", {
      workflowId: "w",
    });
    const { system, applicationToolNames } = buildContext(w, run);
    const watcher = deliveryMode === "on_condition";
    expect(applicationToolNames).toEqual(
      new Set([
        "query_work_handoff",
        "read_skill_source",
        "read_chat_context",
        ...(watcher ? ["report_watcher_result"] : []),
      ]),
    );
    expect(system.includes("report_watcher_result")).toBe(watcher);
    expect(system).not.toContain("search_tool");
    expect(system).toContain("read_web");
  }
});

test("a previously visible tool rechecks its grant before returning cached data", async () => {
  const { w, run } = interactive("101");
  const store = {
    change: async (_id: string, apply: (current: Workspace) => unknown) =>
      apply(w),
  } as unknown as Store;
  const { applicationToolNames } = buildContext(w, run);
  const tool = applicationTools(store, w.id, run.id, run.fence).find(
    (t) => t.name === "read_instructions",
  );
  if (!tool) throw Error("missing read tool");
  expect(applicationToolNames.has(tool.name)).toBe(true);
  await tool.execute("same", {});
  run.skillPins = [];
  expect(buildContext(w, run).applicationToolNames.has(tool.name)).toBe(false);
  await expect(tool.execute("same", {})).rejects.toThrow("tool_not_granted");
});
