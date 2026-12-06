import type { Workspace } from "../domain.ts";
import { eligible, runAllowed } from "../workspaces/policy.ts";
import { retainedSource } from "../workspaces/threads.ts";
import { attachmentErrors, isAudioAttachment } from "./attachments.ts";
import type { Message } from "./router.ts";

const englishRetry = /^(?:retry|try (?:it )?again)$/i;
const chineseRetry = /^(?:重[试試]|再[试試])(?:一下|一次|下)?$/;

/** Bare retries are guidance, not authorization to replay a request or recall a task. */
export function privateRetryReply(
  w: Workspace,
  msg: Message,
  botId: string,
  attachmentCount: number,
) {
  if (
    msg.chat.type !== "private" ||
    msg.from?.id !== msg.chat.id ||
    msg.from.is_bot ||
    msg.sender_chat ||
    msg.forward_origin ||
    msg.is_automatic_forward ||
    msg.reply_to_message?.forward_origin ||
    msg.quote?.is_manual ||
    attachmentCount ||
    w.settings.paused
  )
    return;
  const phrase = msg.text
    ?.trim()
    .replace(/[.!?。！？]+$/, "")
    .trim()
    .replace(/\s+/g, " ");
  if (!phrase) return;
  const chinese = chineseRetry.test(phrase);
  if (!chinese && !englishRetry.test(phrase)) return;
  const actor = String(msg.from.id);
  if (!eligible(w, actor)) return;

  const ask = chinese
    ? "你想重试什么？请补充要重试的请求。"
    : "What would you like me to retry? Please tell me what you want me to do.";
  const topic = msg.message_thread_id ?? 0;
  const anchor = msg.reply_to_message?.message_id;
  if (!topic && anchor === undefined) return ask;

  const threads = new Set(
    w.threads
      ?.filter(
        (t) =>
          !t.kind &&
          t.actor === actor &&
          t.chatId === actor &&
          t.botId === botId &&
          (t.topicId ?? 0) === topic,
      )
      .map((t) => t.id),
  );
  const runs = w.runs.filter(
    (r) =>
      !r.workflowId &&
      r.actor === actor &&
      r.chatId === actor &&
      r.topicId === topic &&
      r.threadId &&
      threads.has(r.threadId),
  );
  const delivery =
    anchor === undefined
      ? undefined
      : w.deliveries.findLast(
          (d) =>
            d.state === "sent" &&
            d.remoteId === anchor &&
            d.actor === actor &&
            d.chatId === actor &&
            d.topicId === topic &&
            (d.deliveredTopicId ?? d.topicId) === topic &&
            (!d.botId || d.botId === botId),
        );
  const anchored =
    anchor === undefined
      ? undefined
      : runs.findLast((r) => delivery?.runId === r.id || r.replyTo === anchor);
  // An unrecognized reply is not a cross-Topic lookup. Only a native Topic can
  // supply a default, and a later turn must not revive an earlier failure.
  const target = anchored ?? (topic ? runs.at(-1) : undefined);
  if (
    target?.status !== "failed" ||
    !target.error?.startsWith("audio_") ||
    !Object.hasOwn(attachmentErrors, target.error) ||
    !runAllowed(w, target) ||
    !w.messages.some(
      (source) =>
        source.id === `${botId}:${actor}:${target.replyTo}` &&
        source.runId === target.id &&
        source.threadId === target.threadId &&
        source.role === "user" &&
        source.author === actor &&
        source.chatId === actor &&
        source.topicId === topic &&
        source.attachments?.some(isAudioAttachment) &&
        retainedSource(w, source),
    )
  )
    return ask;

  if (!w.chatModel?.transcriptionProviderId)
    return chinese
      ? "语音转写尚未开启。请让工作区管理员选择转写服务，或直接发送文字。"
      : attachmentErrors.audio_plugin_disabled;
  if (target.error === "audio_plugin_disabled")
    return chinese
      ? "你发送那条语音时，转写还未开启。请重新发送语音，或直接发送文字。"
      : "Voice transcription was disabled when you sent that recording. Send it again or type your request.";
  return chinese
    ? "那条语音没有转写成功。请重新录一段语音，或直接发送文字。"
    : "That recording wasn't transcribed. Send a fresh voice note or type your request.";
}
