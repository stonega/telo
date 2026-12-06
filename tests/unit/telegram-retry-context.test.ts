import { expect, test } from "bun:test";
import type { Workspace } from "../../src/domain.ts";
import { notifyRunFailure } from "../../src/telegram/feedback.ts";
import { privateRetryReply } from "../../src/telegram/retry-context.ts";
import type { Message } from "../../src/telegram/router.ts";
import { createRun } from "../../src/workspaces/service.ts";
import { workspace } from "../fixtures.ts";

const botId = "999";
const actor = "101";
const ask = /^What would you like me to retry/;
const disabled = /^Voice transcription is disabled/;

function message(topic: number, anchor?: number): Message {
  return {
    text: "try again",
    message_id: 40,
    date: Math.floor(Date.now() / 1000),
    chat: { id: Number(actor), type: "private" },
    from: { id: Number(actor), is_bot: false },
    message_thread_id: topic || undefined,
    reply_to_message: anchor === undefined ? undefined : { message_id: anchor },
  };
}

function failedVoice(w: Workspace, topic: number) {
  const run = createRun(w, actor, "Spoken request", actor, topic, "fake", {
    botId,
    replyTo: 10,
  });
  const source = w.messages.find((m) => m.runId === run.id);
  if (!source) throw Error("Missing voice fixture source");
  source.attachments = [{ kind: "voice", botId, fileId: "voice" }];
  run.status = "failed";
  run.error = "audio_plugin_disabled";
  notifyRunFailure(w, run);
  const delivery = w.deliveries.at(-1);
  if (!delivery) throw Error("Missing voice failure delivery");
  delivery.state = "sent";
  delivery.remoteId = 11;
  return { run, source, delivery };
}

test("short retry uses only the latest request in the current native Topic unless a retained reply selects a turn", () => {
  const w = workspace();
  failedVoice(w, 7);
  expect(privateRetryReply(w, message(7), botId, 0)).toMatch(disabled);
  expect(privateRetryReply(w, message(7, 33), botId, 0)).toMatch(disabled);
  expect(privateRetryReply(w, message(8, 11), botId, 0)).toMatch(ask);
  expect(privateRetryReply(w, message(7, 11), "998", 0)).toMatch(ask);
  expect(
    privateRetryReply(
      w,
      {
        ...message(7, 11),
        chat: { id: 202, type: "private" },
        from: { id: 202, is_bot: false },
      },
      botId,
      0,
    ),
  ).toMatch(ask);

  const later = createRun(w, actor, "Another request", actor, 7, "fake", {
    botId,
    replyTo: 12,
  });
  later.status = "succeeded";
  expect(privateRetryReply(w, message(7), botId, 0)).toMatch(ask);
  expect(privateRetryReply(w, message(7, 12), botId, 0)).toMatch(ask);
  expect(privateRetryReply(w, message(7, 10), botId, 0)).toMatch(disabled);
  expect(privateRetryReply(w, message(7, 11), botId, 0)).toMatch(disabled);
});

test("main-chat retry needs a retained reply and cannot reach a Topic failure delivered in main chat", () => {
  const w = workspace();
  const { delivery } = failedVoice(w, 7);
  delivery.deliveredTopicId = 0;
  expect(privateRetryReply(w, message(0, 11), botId, 0)).toMatch(ask);

  const own = workspace();
  failedVoice(own, 0);
  expect(privateRetryReply(own, message(0), botId, 0)).toMatch(ask);
  expect(privateRetryReply(own, message(0, 33), botId, 0)).toMatch(ask);
  expect(privateRetryReply(own, message(0, 11), botId, 0)).toMatch(disabled);
});

test("short retry asks for details when access or retention prevents resolving the failure", () => {
  const w = workspace();
  const { source } = failedVoice(w, 7);
  source.expiresAt = new Date(0).toISOString();
  expect(privateRetryReply(w, message(7, 11), botId, 0)).toMatch(ask);
  w.members = w.members.filter((member) => member.id !== actor);
  expect(privateRetryReply(w, message(7, 11), botId, 0)).toBeUndefined();
});

test("retry guidance recognizes short English and Chinese requests without consuming qualified input", () => {
  const w = workspace();
  const { run } = failedVoice(w, 7);
  w.chatModel = {
    revision: 1,
    selection: { providerId: "example", model: "example" },
    transcriptionProviderId: "voice",
  };
  const retry = message(7);
  expect(
    privateRetryReply(w, { ...retry, text: " Try   IT again! " }, botId, 0),
  ).toMatch(/send it again/i);
  run.error = "audio_no_speech";
  expect(
    privateRetryReply(w, { ...retry, text: "再試一次。" }, botId, 0),
  ).toMatch(/重新录/);
  for (const input of [
    { ...retry, text: "try again with the staging repository" },
    { ...retry, text: "continue" },
    { ...retry, quote: { text: "some reference", is_manual: true } },
    { ...retry, chat: { ...retry.chat, type: "supergroup" as const } },
    {
      ...retry,
      forward_origin: {
        type: "hidden_user" as const,
        date: retry.date,
        sender_user_name: "Someone",
      },
    },
  ])
    expect(privateRetryReply(w, input, botId, 0)).toBeUndefined();
  expect(privateRetryReply(w, retry, botId, 1)).toBeUndefined();
});
