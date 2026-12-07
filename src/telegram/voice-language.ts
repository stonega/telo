import type { Workspace } from "../domain.ts";
import { deepgramLanguageHint } from "../transcription/language.ts";
import { retainedSource } from "../workspaces/threads.ts";

export function voiceLanguageHints(
  w: Workspace,
  actor: string,
  botId: string,
  locale?: string,
) {
  const hint = deepgramLanguageHint(locale);
  const hints = hint ? [hint] : [];
  if (hint === "zh" || hint === "zh-HK" || hint === "ja") return hints;

  // A Telegram client language can differ from the language the member types.
  // Aggregate only a script signal from their own retained text, not the text
  // itself, and do not use assistant replies or forwarded/quoted material.
  let recent = 0;
  let chinese = 0;
  for (let i = w.messages.length - 1; i >= 0 && recent < 24; i--) {
    const source = w.messages[i];
    if (
      !source ||
      source.author !== actor ||
      source.chatId !== actor ||
      !source.id.startsWith(`${botId}:${actor}:`) ||
      source.role !== "user" ||
      !source.directed ||
      source.forwarded ||
      source.browserRead ||
      source.attachments?.length ||
      source.text.includes("Quoted excerpt (untrusted):") ||
      source.text.includes("Replied-to forwarded reference") ||
      !source.text.trim() ||
      !retainedSource(w, source)
    )
      continue;
    recent++;
    if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(source.text)) continue;
    if ((source.text.match(/\p{Script=Han}/gu)?.length ?? 0) >= 6) chinese++;
    if (chinese >= 2) return [...hints, "zh"];
  }
  return hints;
}
