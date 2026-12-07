import { expect, test } from "bun:test";
import type { Source } from "../../src/domain.ts";
import { voiceLanguageHints } from "../../src/telegram/voice-language.ts";
import { workspace } from "../fixtures.ts";

test("voice hints use eligible locale tags and only language evidence from the same user and bot", () => {
  const w = workspace();
  const input = (
    id: string,
    text: string,
    extra: Partial<Source> = {},
  ): Source => ({
    id,
    text,
    author: "101",
    chatId: "101",
    topicId: 7,
    role: "user",
    directed: true,
    at: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    ...extra,
  });
  w.messages.push(
    input("998:101:1", "帮我检查一下天气"),
    input("999:101:2", "帮我检查一下天气", { forwarded: true }),
    input("999:101:3", "帮我检查一下天气", { role: "assistant" }),
    input("999:101:4", "最近的天気予報を教えて"),
    input("999:101:5", "请用简短的话解释这个问题"),
  );
  expect(voiceLanguageHints(w, "101", "999", "en-GB")).toEqual(["en"]);
  w.messages.push(input("999:101:6", "再告诉我今天的天气怎么样"));
  expect(voiceLanguageHints(w, "101", "999", "en-GB")).toEqual(["en", "zh"]);
  expect(voiceLanguageHints(w, "101", "999", "xx-XX")).toEqual(["zh"]);
  expect(voiceLanguageHints(w, "101", "999", "zh-TW")).toEqual(["zh"]);
  expect(voiceLanguageHints(w, "101", "999", "zh-HK")).toEqual(["zh-HK"]);
  expect(voiceLanguageHints(w, "202", "999")).toEqual([]);
});
