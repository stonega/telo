import { z } from "zod";
import { requireThat } from "../domain.ts";

export const geminiTranscriptionUrl =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export function geminiTranscriptionRequest(
  model: string,
  apiKey: string,
  bytes: Uint8Array,
  mimeType: string,
  signal: AbortSignal,
): RequestInit {
  return {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      "x-goog-api-key": apiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      model: `models/${model.replace(/^models\//u, "")}`,
      input: [
        {
          type: "audio",
          data: Buffer.from(bytes).toString("base64"),
          mime_type: mimeType,
        },
      ],
      store: false,
      generation_config: {
        transcription_config: { mode: { type: "verbatim" } },
      },
    }),
  };
}

const interaction = z.object({
  status: z.literal("completed"),
  steps: z
    .array(z.object({ type: z.string(), content: z.unknown() }))
    .default([]),
});
const textPart = z.object({ type: z.literal("text"), text: z.string() });
const keyError = z.object({
  error: z.object({
    details: z.array(z.object({ reason: z.string().optional() })).optional(),
    message: z.string().optional(),
  }),
});

export function geminiInvalidApiKey(body: string) {
  try {
    const result = keyError.safeParse(JSON.parse(body));
    return (
      result.success &&
      (result.data.error.details?.some(
        (detail) =>
          detail.reason === "API_KEY_INVALID" ||
          detail.reason === "API_KEY_EXPIRED",
      ) ||
        /^api key (?:not valid|expired)[.\s]/iu.test(
          result.data.error.message ?? "",
        ))
    );
  } catch {
    return false;
  }
}

export function geminiTranscript(data: unknown) {
  const parsed = interaction.safeParse(data);
  requireThat(parsed.success, "audio_transcription_failed", 502);
  const text: string[] = [];
  for (const step of parsed.data.steps) {
    if (step.type !== "model_output") continue;
    requireThat(Array.isArray(step.content), "audio_transcription_failed", 502);
    for (const content of step.content) {
      const item = textPart.safeParse(content);
      if (item.success && item.data.text.trim()) text.push(item.data.text);
    }
  }
  return text.join("\n");
}
