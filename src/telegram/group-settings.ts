import { randomUUID } from "node:crypto";
import {
  type Chat,
  type Delivery,
  type Deployment,
  requireThat,
  type Workspace,
} from "../domain.ts";
import type { SetupService } from "../setup/service.ts";
import { validateInstruction } from "../workspaces/instruction.ts";
import {
  audience,
  audit,
  eligible,
  revokeChatWork,
} from "../workspaces/policy.ts";
import { deliver } from "../workspaces/service.ts";
import type { Message, Update } from "./router.ts";

type Change = NonNullable<Delivery["groupChange"]>["change"];

// Delegation is local to one linked chat. Never turn Telegram status into a
// workspace role or reuse an earlier lookup, even for a confirmation tap.
async function authorizeManager(
  setup: SetupService,
  d: Deployment,
  w: Workspace,
  chat: Chat,
  actor: string,
) {
  audience(w, actor, chat.id);
  requireThat(
    chat.active && !w.settings.paused && d.active && !d.paused && d.bot,
    "access_denied",
    403,
  );
  if (eligible(w, actor, true)) return;
  requireThat(chat.delegateAdmins, "group_delegation_required", 403);
  let status: string | undefined;
  try {
    const client = await setup.client(d);
    const member = await client.call<{ status: string }>("getChatMember", {
      chat_id: Number(chat.id),
      user_id: Number(actor),
    });
    status = member.status;
  } catch {
    // An unavailable Telegram lookup confers no authority.
  }
  requireThat(
    status === "creator" || status === "administrator",
    "telegram_admin_required",
    403,
  );
}

export async function proposeGroupChange(
  setup: SetupService,
  d: Deployment,
  w: Workspace,
  chat: Chat,
  actor: string,
  msg: Message,
  action: string,
  args: string,
) {
  requireThat(
    d.bot &&
      !msg.forward_origin &&
      !msg.sender_chat &&
      !msg.from?.is_bot &&
      String(msg.from?.id) === actor,
    "access_denied",
    403,
  );
  await authorizeManager(setup, d, w, chat, actor);
  let change: Change;
  let text: string;
  if (action === "grouprule") {
    const body = args.trim() === "clear" ? "" : args.trim();
    if (body) validateInstruction(body);
    requireThat(
      args.trim() && body.length <= 2000,
      "invalid_command_arguments",
    );
    change = { kind: "rule", body };
    text = body
      ? `Replace this group's instruction for all topics?\n\n${body}`
      : "Remove this group's instruction for all topics?";
  } else {
    requireThat(
      action === "capture" && ["on", "off"].includes(args),
      "invalid_command_arguments",
    );
    change = { kind: "collection", enabled: args === "on" };
    text = change.enabled
      ? "Enable collection for this group? Received messages, including those of nonmembers, may appear in team recaps."
      : "Disable collection for this group? Only directed messages will be stored.";
  }
  const id = randomUUID();
  deliver(w, actor, chat.id, text, {
    id,
    topicId: msg.message_thread_id,
    replyTo: msg.message_id,
    buttons: [
      [
        { text: "Confirm", callback_data: `group_save:${id}` },
        { text: "Cancel", callback_data: `group_cancel:${id}` },
      ],
    ],
  });
  const item = w.deliveries.find((item) => item.id === id);
  requireThat(item, "not_found");
  item.groupChange = {
    consentAt: chat.consentAt,
    change,
    botId: d.bot.id,
    revision: chat.repositoryRevision ?? 0,
    expiresAt: Date.now() + 600000,
  };
  audit(w, actor, "chat.change_proposed", chat.id);
}

export async function confirmGroupChange(
  setup: SetupService,
  d: Deployment,
  w: Workspace,
  callback: NonNullable<Update["callback_query"]>,
  id: string,
  save: boolean,
) {
  const item = w.deliveries.find((item) => item.id === id);
  const pending = item?.groupChange;
  const msg = callback.message;
  const actor = String(callback.from.id);
  requireThat(
    item &&
      pending &&
      msg &&
      d.bot &&
      pending.botId === d.bot.id &&
      !callback.from.is_bot &&
      !msg.sender_chat &&
      actor === item.actor &&
      item.state === "sent" &&
      item.remoteId === msg.message_id &&
      item.chatId === String(msg.chat.id) &&
      item.topicId === (msg.message_thread_id ?? 0),
    "access_denied",
    403,
  );
  const chat = w.chats.find((c) => c.id === item.chatId && c.active);
  requireThat(
    chat &&
      pending.expiresAt > Date.now() &&
      (pending.change.kind !== "collection" ||
        chat.consentAt === pending.consentAt) &&
      pending.revision === (chat.repositoryRevision ?? 0),
    "group_change_expired",
    409,
  );
  if (!save) {
    item.groupChange = undefined;
    audit(w, actor, "chat.change_cancelled", chat.id);
    return "Cancelled.";
  }
  await authorizeManager(setup, d, w, chat, actor);
  const change = pending.change;
  const at = new Date().toISOString();
  const binding = chat.repository;
  if (change.kind === "rule") {
    chat.groupRule = change.body
      ? { body: change.body, author: actor, at }
      : undefined;
  } else {
    requireThat(change.kind === "collection", "group_change_expired", 409);
    chat.collection = change.enabled;
    chat.consentBy = actor;
    chat.consentAt = at;
  }
  item.groupChange = undefined;
  if (change.kind !== "collection") {
    chat.repositoryRevision = pending.revision + 1;
    if (binding) binding.revision = chat.repositoryRevision;
    revokeChatWork(w, { chatId: chat.id });
  }
  audit(
    w,
    actor,
    `chat.${change.kind}_changed`,
    chat.id,
    chat.repositoryRevision,
  );
  deliver(
    w,
    actor,
    chat.id,
    change.kind === "collection"
      ? chat.collection
        ? "Group message collection enabled."
        : "Group message collection disabled."
      : chat.groupRule
        ? "Group instruction saved."
        : "Group instruction removed.",
    { topicId: item.topicId },
  );
  return "Saved.";
}
