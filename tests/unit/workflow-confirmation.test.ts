import { expect, test } from "bun:test";
import { workflowConfirmation } from "../../src/agent/workflow-confirmation.ts";
import type { WorkflowSpec } from "../../src/domain.ts";
import { activateWorkflow } from "../../src/workflows/service.ts";
import { spec, workspace } from "../fixtures.ts";

function schedule(overrides: Partial<WorkflowSpec> = {}) {
  const w = workspace();
  const { workflow } = activateWorkflow(w, "101", {
    ...spec(w),
    skillId: undefined,
    name: "周报",
    topicId: 1234567,
    ...overrides,
  });
  const update = (changes: Partial<WorkflowSpec>) =>
    activateWorkflow(w, "101", { ...workflow.spec, ...changes }, workflow)
      .workflow;
  return { workflow, update };
}

test("creation and time changes use the saved local time and the current conversation", () => {
  const { workflow, update } = schedule();
  expect(workflowConfirmation(workflow, "每周五发周报")).toBe(
    "我会每周五 17:00（Asia/Taipei）把「周报」发到这里。",
  );
  const changed = update({
    recurrence: { ...workflow.spec.recurrence, hour: 10 },
  });
  expect(workflowConfirmation(changed, "改到十点", "不用改时间。")).toBe(
    "改好了。我会每周五 10:00（Asia/Taipei）把「周报」发到这里。",
  );
});

test("one-time reminders show the local calendar date across UTC midnight", () => {
  const { workflow } = schedule({
    name: "出门提醒",
    recurrence: {
      frequency: "once",
      runAt: "2099-01-01T23:30:00Z",
      timezone: "Asia/Taipei",
    },
  });
  const text = workflowConfirmation(workflow, "明早提醒我");
  expect(text).toContain("2099年1月2日");
  expect(text).toContain("07:30");
  expect(text).not.toContain("23:30");
});

test("a description is only used for a saved content edit, with a short fallback for missing or unsuitable text", () => {
  const { update } = schedule();
  const request = "改成只发待办";
  const summary = "以后周报里只列待办。";
  expect(workflowConfirmation(update({}), request, summary)).toBe(
    "「周报」改好了。",
  );
  const changed = update({
    format: "只列待办",
    trigger: { kind: "schedule" },
    deliveryMode: "always",
  });
  expect(workflowConfirmation(changed, request, summary)).toBe(summary);
  for (const invalid of [
    undefined,
    "  ",
    "已改。\nBudget: none",
    "已改。[source:123]",
    "改好了，见 https://t.me/example",
    "改好后发往 1234567",
    "改".repeat(181),
    "Schedule updated: weekly report",
  ]) {
    expect(workflowConfirmation(changed, request, invalid)).toBe(
      "「周报」改好了。",
    );
  }
});

test("condition checks, event triggers and pauses do not promise a scheduled delivery", () => {
  const { workflow, update } = schedule({
    name: "CI failures",
    recurrence: { frequency: "interval", intervalMinutes: 30, timezone: "UTC" },
    deliveryMode: "on_condition",
  });
  expect(workflowConfirmation(workflow, "Check for failures")).toBe(
    "I’ll check “CI failures” every 30 minutes (UTC) and only notify you here if the condition is met.",
  );
  const event = update({
    trigger: {
      kind: "github_event",
      event: "check_suite_failed",
      cooldownMinutes: 15,
    },
  });
  const reply = workflowConfirmation(event, "Watch for GitHub events");
  expect(reply).toContain("when GitHub checks fail");
  expect(reply).not.toMatch(/30 minutes|UTC|paused/);
  event.status = "paused";
  const paused = update({ format: "one line" });
  expect(
    workflowConfirmation(paused, "Keep it short", "I’ll send this now."),
  ).toBe("I’ve updated “CI failures”. It’s still paused.");
});
