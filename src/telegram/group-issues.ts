import { randomUUID } from "node:crypto";
import {
  type Deployment,
  type GroupIssueDelivery,
  type GroupRepository,
  groupTargets,
  requireThat,
  type Workspace,
} from "../domain.ts";
import { issueDestination } from "../github/issues.ts";
import { groupRequestTarget } from "../github/repository-context.ts";
import { fingerprint } from "../setup/credentials.ts";
import type { SetupService } from "../setup/service.ts";
import { groupIssueScope } from "../workspaces/group-issues.ts";
import { groupRepositoryCurrent } from "../workspaces/group-repository.ts";
import { audit, eligible } from "../workspaces/policy.ts";
import { deliver } from "../workspaces/service.ts";
import { verifyGroupReporter } from "./group-membership.ts";
import type { Message, Update } from "./router.ts";

const minute = 60000;
const guidance =
  "Name one bound repository and give a title. For example, ask me to open an issue in owner/repo Login times out. Put details on the following lines.";
const duplicate =
  "This feedback is already pending or was recently submitted. Check before submitting again.";

// No model, history, quoted material, attachments or forwarded commands.
// A direct mention/reply must explicitly request issue submission.
function issueText(cmd: { name: string; args: string }, member: boolean) {
  if (cmd.name === "issue") return cmd.args.trim();
  if (member || cmd.name !== "ask") return;
  const english =
    /^(?:please\s+)?(?:file|submit|open|create|raise)\s+(?:an?\s+)?(?:github\s+)?issue\b(?:\s+(?:in|for|on)\s+)?/i;
  const chinese =
    /^(?:请|請)?(?:帮我|幫我)?(?:在|给|給|向|为|為)?\s*([\w.-]+\/[\w.-]+)?\s*(?:提(?:交)?|创建|建立|新建|開|开)(?:一?[个個条條])?\s*(?:github\s*)?issue/i;
  const match =
    english.exec(cmd.args) ??
    chinese.exec(cmd.args) ??
    /^issue\s*[:：]/i.exec(cmd.args);
  if (!match) return;
  return [
    match[1],
    cmd.args.slice(match[0].length).replace(/^[\s,:：，-]+/, ""),
  ]
    .filter(Boolean)
    .join(" ");
}

function parseFeedback(binding: GroupRepository, text: string) {
  const [first = "", ...lines] = text.split(/\r?\n/);
  const id = groupRequestTarget(binding, first);
  const targets = groupTargets(binding);
  const repo = targets.find((r) => r.repositoryId === id);
  if (!repo) return;
  const short = repo.full_name.split("/")[1];
  const token = first.match(/^([\w./-]+)(?:[\s:：，,]+|$)/)?.[1];
  const named =
    token &&
    (token.toLowerCase() === repo.full_name.toLowerCase() ||
      (targets.length > 1 && token.toLowerCase() === short?.toLowerCase()));
  const title = (
    named ? first.slice(token.length).replace(/^[\s:：，,]+/, "") : first
  ).trim();
  const body = lines.join("\n").trim();
  // Echo only the reporter's own identifier for a private target.
  const destination = !repo.private
    ? repo.full_name
    : targets.length === 1
      ? "this group's private repository"
      : named
        ? `the private repository ${token}`
        : "the named private repository";
  return { repo, title, body, destination };
}

function posted(w: Workspace, chatId: string, digest: string) {
  return w.deliveries.some(
    (d) =>
      d.chatId === chatId &&
      d.groupIssue?.kind === "review" &&
      d.groupIssue.digest === digest &&
      d.groupIssue.decision === "approved" &&
      Date.parse(d.at) > Date.now() - 24 * 60 * minute &&
      w.approvals.some(
        (a) =>
          a.groupIssueReviewId === d.id &&
          a.issue?.state !== "failed" &&
          a.decision === "approved",
      ),
  );
}

export function offerGroupIssue(
  w: Workspace,
  deployment: Deployment,
  msg: Message,
  cmd: { name: string; args: string },
) {
  if (
    !deployment.bot ||
    !msg.from ||
    msg.from.is_bot ||
    msg.sender_chat ||
    msg.forward_origin ||
    msg.is_automatic_forward ||
    !["group", "supergroup"].includes(msg.chat.type)
  )
    return false;
  const actor = String(msg.from.id);
  const chatId = String(msg.chat.id);
  const text = issueText(cmd, eligible(w, actor));
  if (text === undefined) return false;
  const chat = w.chats.find((c) => c.id === chatId && c.active);
  const binding = chat?.repository;
  if (!chat || !binding) return false;
  const botId = deployment.bot.id;
  if (
    !deployment.active ||
    deployment.paused ||
    w.settings.paused ||
    chat.departed?.includes(actor) ||
    w.members.some((m) => m.id === actor && !m.active) ||
    !groupRepositoryCurrent(w, chatId, binding, botId) ||
    !w.github
  )
    return true;

  const revision = binding.revision;
  const now = Date.now();
  const recent = w.deliveries.filter(
    (d) =>
      d.chatId === chatId &&
      d.groupIssue &&
      Date.parse(d.at) > now - 15 * minute,
  );
  if (
    recent.some(
      (d) =>
        d.actor === actor && d.replyTo === msg.message_id && d.botId === botId,
    )
  )
    return true;
  const drafts = recent.filter(
    (d) =>
      d.groupIssue?.kind === "review" && Date.parse(d.at) > now - 10 * minute,
  );
  function queue(message: string, feedback: GroupIssueDelivery) {
    const id = randomUUID();
    deliver(w, actor, chatId, message, {
      id,
      topicId: msg.message_thread_id,
      replyTo: msg.message_id,
      buttons:
        feedback.kind === "review"
          ? [
              [
                { text: "Submit issue", callback_data: `issue_submit:${id}` },
                { text: "Cancel", callback_data: `issue_cancel:${id}` },
              ],
            ]
          : undefined,
    });
    const item = w.deliveries.find((d) => d.id === id);
    requireThat(item, "not_found");
    item.groupIssue = feedback;
    item.botId = botId;
    return true;
  }
  function notice(message: string) {
    const notices = recent.filter(
      (d) => d.groupIssue?.kind === "notice" && Date.parse(d.at) > now - minute,
    );
    if (notices.length >= 5 || notices.some((d) => d.actor === actor))
      return true;
    return queue(message, { kind: "notice", revision });
  }
  if (
    drafts.length >= 20 ||
    drafts.filter((d) => d.actor === actor).length >= 3
  )
    return notice("Too many issue requests. Please try again in ten minutes.");
  if (
    recent.some(
      (d) =>
        d.actor === actor &&
        d.groupIssue?.kind === "review" &&
        !d.groupIssue.decision &&
        d.groupIssue.expiresAt > now &&
        d.groupIssue.githubRevision === w.github?.revision &&
        ["pending", "sending", "sent"].includes(d.state) &&
        groupIssueScope(w, d, botId),
    )
  )
    return notice("Submit or cancel your pending issue in this group first.");
  const parsed = parseFeedback(binding, text);
  if (!parsed) return notice(guidance);
  const { repo, title, body, destination } = parsed;
  if (!title) return notice(guidance);
  if (title.length > 256 || body.length > 3000)
    return notice(
      "Use up to 256 characters for the title and 3,000 for the details.",
    );
  const digest = fingerprint([
    repo.repositoryId,
    `${title}\n${body}`
      .normalize("NFKC")
      .replace(/\s+/g, " ")
      .toLowerCase()
      .trim(),
  ]);
  if (posted(w, chatId, digest)) return notice(duplicate);
  const card = [
    `Submit a GitHub issue to ${destination}?`,
    `Title: ${title}`,
    body,
    "Only the sender can confirm within 15 minutes. The title and details will be published to the repository.",
  ]
    .filter(Boolean)
    .join("\n");
  return queue(card, {
    kind: "review",
    revision: binding.revision,
    repositoryId: repo.repositoryId,
    githubRevision: w.github.revision,
    title,
    body,
    digest,
    expiresAt: now + 15 * minute,
  });
}

export async function confirmGroupIssue(
  setup: SetupService,
  deployment: Deployment,
  w: Workspace,
  callback: NonNullable<Update["callback_query"]>,
  id: string,
  submit: boolean,
) {
  const msg = callback.message;
  const item = w.deliveries.find((d) => d.id === id);
  const review = item?.groupIssue;
  const actor = String(callback.from.id);
  requireThat(
    deployment.active &&
      !deployment.paused &&
      deployment.bot &&
      item &&
      review?.kind === "review" &&
      item.state === "sent" &&
      item.actor === actor &&
      !callback.from.is_bot &&
      msg?.from?.is_bot &&
      String(msg.from.id) === deployment.bot.id &&
      !msg.sender_chat &&
      !msg.forward_origin &&
      !msg.is_automatic_forward &&
      ["group", "supergroup"].includes(msg.chat.type) &&
      item.chatId === String(msg.chat.id) &&
      item.remoteId === msg.message_id &&
      item.topicId === (msg.message_thread_id ?? 0),
    "access_denied",
    403,
  );
  const binding = groupIssueScope(w, item, deployment.bot.id);
  requireThat(
    binding &&
      !review.decision &&
      review.expiresAt > Date.now() &&
      w.github?.revision === review.githubRevision,
    "group_issue_expired",
    409,
  );
  if (!submit) {
    review.decision = "rejected";
    audit(w, actor, "github.group_issue_cancelled", id);
    return "Cancelled.";
  }
  requireThat(
    !posted(w, item.chatId, review.digest),
    "group_issue_duplicate",
    409,
  );
  await verifyGroupReporter(setup, deployment, item);
  requireThat(review.expiresAt > Date.now(), "group_issue_expired", 409);
  const payload = issueDestination(w, {
    repositoryId: review.repositoryId,
    title: review.title,
    body: review.body,
    revision: review.githubRevision,
  });
  review.decision = "approved";
  w.approvals.push({
    id,
    actor,
    kind: "github_issue",
    target: String(review.repositoryId),
    version: payload.revision,
    hash: fingerprint(payload),
    payload,
    expiresAt: new Date(review.expiresAt).toISOString(),
    groupIssueReviewId: item.id,
    decision: "approved",
  });
  audit(w, actor, "github.group_issue_confirmed", id);
  return "Confirmed. Queued for GitHub.";
}
