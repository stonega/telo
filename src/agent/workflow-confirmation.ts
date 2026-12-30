import type {
  AutomationTrigger,
  Recurrence,
  Workflow,
  WorkflowSpec,
} from "../domain.ts";
import { fingerprint } from "../setup/credentials.ts";

export const changeSummaryLimit = 180;

function plainSummary(value: unknown, zh: boolean) {
  if (typeof value !== "string") return;
  const text = value.trim();
  if (!text || text.length > changeSummaryLimit) return;
  if (zh && !/\p{Script=Han}/u.test(text)) return;
  // The saved confirmation bypasses the normal final-answer citation pass.
  if (/[\r\n[\]<>:]|t\.me\/|\d{7,}|\b[\da-f]{8}-[\da-f]{4}-/i.test(text))
    return;
  return text;
}

function timing(spec: WorkflowSpec) {
  return fingerprint({
    trigger: spec.trigger ?? { kind: "schedule" },
    recurrence: spec.recurrence,
    deliveryMode: spec.deliveryMode ?? "always",
  });
}

function eventTime(
  event: Exclude<AutomationTrigger, { kind: "schedule" }>,
  zh: boolean,
) {
  if (event.kind === "plugin_event") {
    const name = event.eventName.replaceAll("_", " ");
    return zh
      ? `插件发来「${name}」通知时`
      : `when the plugin reports “${name}”`;
  }
  const descriptions = {
    check_suite_failed: ["GitHub 检查失败时", "when GitHub checks fail"],
    issue_opened: ["有人新建 Issue 时", "when someone opens an issue"],
    issue_labeled: ["有人给 Issue 加标签时", "when someone labels an issue"],
    pull_request_opened: ["有人新建 PR 时", "when someone opens a PR"],
    pull_request_ready: ["PR 可以评审时", "when a PR is ready for review"],
  };
  return descriptions[event.event][zh ? 0 : 1];
}

function localSchedule(rule: Recurrence, zh: boolean) {
  const zone = zh ? `（${rule.timezone}）` : ` (${rule.timezone})`;
  if (rule.frequency === "once") {
    const when = new Intl.DateTimeFormat(zh ? "zh-CN" : "en-US", {
      timeZone: rule.timezone,
      dateStyle: "long",
      timeStyle: "short",
      hourCycle: "h23",
    }).format(new Date(rule.runAt ?? ""));
    return (zh ? when : `on ${when}`) + zone;
  }
  if (rule.frequency === "interval")
    return (
      (zh
        ? `每隔 ${rule.intervalMinutes} 分钟`
        : `every ${rule.intervalMinutes} minutes`) + zone
    );

  const time = `${String(rule.hour).padStart(2, "0")}:${String(rule.minute).padStart(2, "0")}`;
  let days = zh ? "每天" : "every day";
  if (rule.frequency === "weekdays") days = zh ? "每周一到周五" : "on weekdays";
  if (rule.frequency === "weekly") {
    const day = (rule.weekday ?? 1) - 1;
    days = zh
      ? `每周${"一二三四五六日"[day]}`
      : `every ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][day]}`;
  }
  if (rule.frequency === "monthly") {
    const day = rule.dayOfMonth;
    days = zh
      ? day === "last"
        ? "每月最后一天"
        : `每月 ${day} 日`
      : `on ${day === "last" ? "the last day" : `day ${day}`} of each month`;
  }
  return (zh ? `${days} ${time}` : `${days} at ${time}`) + zone;
}

// This text is persisted with the activation and reused on interrupted delivery.
// A model can describe a content edit, but timing and state come from the save.
export function workflowConfirmation(
  workflow: Workflow,
  request: string,
  changeSummary?: unknown,
) {
  const { spec, status, nextAt } = workflow;
  const previous = workflow.versions.at(-2)?.spec;
  const zh =
    /\p{Script=Han}/u.test(request) &&
    !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(request);
  const name = spec.name.replace(/\s+/g, " ");
  const updated = zh ? `「${name}」改好了。` : `I’ve updated “${name}”.`;
  if (status === "paused")
    return zh ? `${updated}目前仍在暂停中。` : `${updated} It’s still paused.`;

  const event =
    spec.trigger && spec.trigger.kind !== "schedule" ? spec.trigger : undefined;
  if (!event && !nextAt)
    return zh
      ? `「${name}」已保存，但没有下次执行时间。`
      : `I saved “${name}”, but there’s no upcoming run.`;

  if (previous && timing(previous) === timing(spec)) {
    if (spec.task === previous.task && spec.format === previous.format)
      return updated;
    return plainSummary(changeSummary, zh) ?? updated;
  }

  const when = event
    ? eventTime(event, zh)
    : localSchedule(spec.recurrence, zh);
  const conditional = spec.deliveryMode === "on_condition";
  if (zh) {
    const start =
      (previous ? "改好了。" : "") + (event ? `${when}，我会` : `我会${when}`);
    return conditional
      ? `${start}检查「${name}」，满足条件才在这里通知你。`
      : `${start}把「${name}」发到这里。`;
  }
  const start = previous ? "I’ve updated the schedule. " : "";
  return conditional
    ? `${start}I’ll check “${name}” ${when} and only notify you here if the condition is met.`
    : `${start}I’ll send “${name}” here ${when}.`;
}
