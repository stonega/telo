import type { Run, Workspace } from "../domain.ts";
import { telegramWidgetAvailable } from "../telegram/widgets.ts";
import { eligible } from "../workspaces/policy.ts";
import { hasDiscussionMemory } from "../workspaces/threads.ts";

export const workflowTools: ReadonlySet<string> = new Set([
  "read_chat_context",
  "read_instructions",
  "load_skill",
  "query_model_cost",
  "query_work_handoff",
  "read_skill_source",
  "send_telegram_widget",
  "report_watcher_result",
]);

const privateNotifications = [
  "manage_github_notifications",
  "manage_github_repository_rules",
  "manage_plugin_notifications",
];

// This only exposes the control. The Telegram service verifies delegated
// status again on the current group and actor before each change.
export function canRequestGroupChange(w: Workspace, r: Run) {
  return (
    !r.workflowId &&
    r.actor !== r.chatId &&
    eligible(w, r.actor) &&
    w.chats.some(
      (c) =>
        c.id === r.chatId &&
        c.active &&
        !c.departed?.includes(r.actor) &&
        (eligible(w, r.actor, true) || c.delegateAdmins === true),
    )
  );
}

// Instruction proposals are personal in private and workspace-wide in groups.
// Scheduled report corrections have their own owner check.
export function canProposeChatInstruction(w: Workspace, r: Run) {
  return !r.workflowId && eligible(w, r.actor, r.chatId !== r.actor);
}

/** Recompute from the current run inside each tool transaction, including replay. */
export function applicationGrants(w: Workspace, r: Run): Set<string> {
  const grants = new Set<string>(["query_work_handoff", "read_skill_source"]);
  for (const pin of r.skillPins) {
    const version = w.skills.find((s) => s.id === pin.id)?.published[
      pin.version - 1
    ];
    for (const name of version?.tools ?? []) grants.add(name);
  }
  if (r.workflowId) {
    const workflow = w.workflows.find((f) => f.id === r.workflowId);
    grants.add("read_chat_context");
    if (!workflow?.spec.skillId) grants.add("query_model_cost");
    if (workflow?.spec.deliveryMode === "on_condition")
      grants.add("report_watcher_result");
    return new Set([...grants].filter((name) => workflowTools.has(name)));
  }
  if (!canProposeChatInstruction(w, r)) grants.delete("propose_instruction");
  for (const name of [
    "propose_skill",
    "save_skill",
    "propose_workflow",
    "manage_telegram",
    ...privateNotifications,
  ])
    grants.add(name);
  if (r.threadId) {
    for (const name of [
      "react_to_message",
      "query_memories",
      "manage_memory",
      "manage_preference",
      "query_chat_history",
      "record_discussion",
      "query_discussions",
    ])
      grants.add(name);
  }
  return grants;
}

/** Local discovery only. Never reuse this snapshot to authorize execution. */
export function visibleApplicationTools(
  w: Workspace,
  r: Run,
): ReadonlySet<string> {
  const names = applicationGrants(w, r);
  if (!telegramWidgetAvailable(w, r)) names.delete("send_telegram_widget");
  if (r.chatId !== r.actor) names.delete("query_model_cost");
  if (r.chatId !== r.actor || !r.threadId)
    for (const name of privateNotifications) names.delete(name);
  if (!hasDiscussionMemory(r)) {
    names.delete("record_discussion");
    names.delete("query_discussions");
  }
  if (!r.threadId) {
    names.delete("query_chat_history");
    names.delete("propose_workflow");
  }
  if (!r.replyTo || r.replyTo < 1) names.delete("react_to_message");
  return names;
}
