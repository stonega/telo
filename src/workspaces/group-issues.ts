import type { Approval, Delivery, Workspace } from "../domain.ts";
import { groupTargets } from "../domain.ts";
import { groupRepositoryCurrent } from "./group-repository.ts";

// This grants no workspace membership, GitHub read access or model/tool access.
// Only direct feedback cards, fixed guidance and receipts use this path.
export function groupIssueScope(w: Workspace, item: Delivery, botId?: string) {
  const chat = w.chats.find((c) => c.id === item.chatId);
  const binding = chat?.repository;
  const feedback = item.groupIssue;
  if (
    !feedback ||
    feedback.revoked ||
    item.runId ||
    !botId ||
    item.botId !== botId ||
    w.settings.paused ||
    !binding ||
    !chat?.active ||
    chat.departed?.includes(item.actor) ||
    w.members.some((m) => m.id === item.actor && !m.active) ||
    feedback.revision !== binding.revision ||
    !groupRepositoryCurrent(w, item.chatId, binding, botId)
  )
    return;
  if (
    feedback.kind === "review" &&
    !groupTargets(binding).some((r) => r.repositoryId === feedback.repositoryId)
  )
    return;
  return binding;
}

export function groupIssueReview(w: Workspace, a: Approval, botId?: string) {
  const item = w.deliveries.find((d) => d.id === a.groupIssueReviewId);
  if (
    item?.groupIssue?.kind !== "review" ||
    item.groupIssue.decision !== "approved" ||
    a.kind !== "github_issue" ||
    a.decision !== "approved" ||
    a.runId ||
    item.actor !== a.actor ||
    item.state !== "sent" ||
    !item.remoteId ||
    a.id !== item.id ||
    !groupIssueScope(w, item, botId)
  )
    return;
  return item;
}

export function groupIssueDeliveryAllowed(
  w: Workspace,
  d: Delivery,
  botId?: string,
) {
  const current = w.deliveries.find((item) => item.id === d.id);
  if (
    !current ||
    current.actor !== d.actor ||
    current.chatId !== d.chatId ||
    current.topicId !== d.topicId ||
    current.text !== d.text ||
    current.state === "cancelled" ||
    current.botId !== d.botId
  )
    return false;
  const binding = groupIssueScope(w, current, botId);
  const feedback = current.groupIssue;
  if (!binding || !feedback) return false;
  if (feedback.kind === "notice")
    return !d.buttons && Date.parse(current.at) + 60000 > Date.now();
  if (feedback.kind === "review")
    return (
      !feedback.decision &&
      feedback.expiresAt > Date.now() &&
      w.github?.revision === feedback.githubRevision
    );
  const approval = w.approvals.find((a) => a.id === feedback.approvalId);
  const review = approval?.issue && groupIssueReview(w, approval, botId);
  return (
    !d.buttons &&
    !!review &&
    review.actor === d.actor &&
    review.chatId === d.chatId &&
    review.topicId === d.topicId
  );
}
