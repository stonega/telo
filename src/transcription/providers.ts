import { Fault, requireThat } from "../domain.ts";
import {
  type TranscriptionType,
  transcriptionDefaultModels,
} from "./config.ts";
import {
  geminiInvalidApiKey,
  geminiTranscript,
  geminiTranscriptionRequest,
  geminiTranscriptionUrl,
} from "./gemini.ts";
import { deepgramLanguageHint } from "./language.ts";

export type TranscriptionTransport = (
  url: string,
  init: RequestInit,
) => Promise<Response>;

export interface AudioMeta {
  name?: string;
  mimeType?: string;
  languageHints?: string[];
}

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 60_000;

const mimeByExtension: Record<string, { ext: string; mimeType: string }> = {
  ogg: { ext: "ogg", mimeType: "audio/ogg" },
  oga: { ext: "ogg", mimeType: "audio/ogg" },
  opus: { ext: "ogg", mimeType: "audio/ogg" },
  mp3: { ext: "mp3", mimeType: "audio/mpeg" },
  m4a: { ext: "m4a", mimeType: "audio/mp4" },
  mp4: { ext: "mp4", mimeType: "audio/mp4" },
  wav: { ext: "wav", mimeType: "audio/wav" },
  flac: { ext: "flac", mimeType: "audio/flac" },
  webm: { ext: "webm", mimeType: "audio/webm" },
  aac: { ext: "m4a", mimeType: "audio/aac" },
};

function sniffAudio(bytes: Uint8Array): { ext: string; mimeType: string } {
  const b = Buffer.from(bytes);
  if (b.length >= 4 && b.subarray(0, 4).toString("ascii") === "OggS")
    return { ext: "ogg", mimeType: "audio/ogg" };
  if (
    b.length >= 12 &&
    b.subarray(0, 4).toString("ascii") === "RIFF" &&
    b.subarray(8, 12).toString("ascii") === "WAVE"
  )
    return { ext: "wav", mimeType: "audio/wav" };
  if (b.length >= 4 && b.subarray(0, 4).toString("ascii") === "fLaC")
    return { ext: "flac", mimeType: "audio/flac" };
  if (b.length >= 8 && b.subarray(4, 8).toString("ascii") === "ftyp")
    return { ext: "m4a", mimeType: "audio/mp4" };
  if (
    b.length >= 4 &&
    b[0] === 0x1a &&
    b[1] === 0x45 &&
    b[2] === 0xdf &&
    b[3] === 0xa3
  )
    return { ext: "webm", mimeType: "audio/webm" };
  if (
    (b.length >= 3 && b.subarray(0, 3).toString("ascii") === "ID3") ||
    (b.length >= 2 && b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0)
  )
    return { ext: "mp3", mimeType: "audio/mpeg" };
  return { ext: "ogg", mimeType: "audio/ogg" };
}

export function inferAudioFormat(
  bytes: Uint8Array,
  meta?: AudioMeta,
): { filename: string; mimeType: string } {
  const extMatch = /\.([a-z0-9]{2,5})$/i.exec(meta?.name ?? "");
  const extKey = extMatch?.[1]?.toLowerCase();
  const byExt = extKey ? mimeByExtension[extKey] : undefined;
  if (byExt) {
    return { filename: `audio.${byExt.ext}`, mimeType: byExt.mimeType };
  }
  const mime = meta?.mimeType?.toLowerCase().split(";")[0]?.trim();
  if (mime === "audio/mpeg" || mime === "audio/mp3")
    return { filename: "audio.mp3", mimeType: "audio/mpeg" };
  if (mime === "audio/wav" || mime === "audio/x-wav" || mime === "audio/wave")
    return { filename: "audio.wav", mimeType: "audio/wav" };
  if (mime === "audio/flac" || mime === "audio/x-flac")
    return { filename: "audio.flac", mimeType: "audio/flac" };
  if (mime === "audio/mp4" || mime === "audio/m4a" || mime === "audio/x-m4a")
    return { filename: "audio.m4a", mimeType: "audio/mp4" };
  if (mime === "audio/webm")
    return { filename: "audio.webm", mimeType: "audio/webm" };
  if (mime === "audio/ogg" || mime === "audio/opus")
    return { filename: "audio.ogg", mimeType: "audio/ogg" };
  const sniffed = sniffAudio(bytes);
  return { filename: `audio.${sniffed.ext}`, mimeType: sniffed.mimeType };
}

async function readBody(response: Response): Promise<string> {
  requireThat(response.body, "audio_transcription_failed", 502);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) return text + decoder.decode();
      size += next.value.byteLength;
      requireThat(
        size <= MAX_RESPONSE_BYTES,
        "audio_transcription_failed",
        502,
      );
      text += decoder.decode(next.value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export async function transcribeAudio(
  type: TranscriptionType,
  apiKey: string,
  model: string | undefined,
  bytes: Uint8Array,
  signal?: AbortSignal,
  meta?: AudioMeta,
  transport: TranscriptionTransport = fetch,
): Promise<string> {
  const effectiveModel = model || transcriptionDefaultModels[type];
  const { filename, mimeType } = inferAudioFormat(bytes, meta);
  const bounded = AbortSignal.any([
    AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ...(signal ? [signal] : []),
  ]);

  let url: string;
  let init: RequestInit;

  if (type === "gemini") {
    url = geminiTranscriptionUrl;
    init = geminiTranscriptionRequest(
      effectiveModel,
      apiKey,
      bytes,
      mimeType,
      bounded,
    );
  } else if (type === "deepgram") {
    const multilingual =
      effectiveModel === "nova-3" || effectiveModel === "nova-3-general";
    const params = new URLSearchParams({
      model: effectiveModel,
      smart_format: "true",
      // Deepgram's single-language detector overrides an explicit language.
      ...(multilingual ? { language: "multi" } : { detect_language: "true" }),
    });
    if (multilingual) {
      const hints = new Set(meta?.languageHints?.map(deepgramLanguageHint));
      for (const hint of [...hints].filter(Boolean).slice(0, 2))
        if (hint) params.append("language_hint", hint);
    }
    url = `https://api.deepgram.com/v1/listen?${params}`;
    init = {
      method: "POST",
      redirect: "error",
      signal: bounded,
      headers: {
        authorization: `Token ${apiKey}`,
        "content-type": mimeType,
        accept: "application/json",
      },
      body: new Blob([new Uint8Array(bytes)], { type: mimeType }),
    };
  } else if (type === "elevenlabs") {
    url = "https://api.elevenlabs.io/v1/speech-to-text";
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(bytes)], { type: mimeType }),
      filename,
    );
    form.append("model_id", effectiveModel);
    form.append("timestamps_granularity", "none");
    init = {
      method: "POST",
      redirect: "error",
      signal: bounded,
      headers: {
        "xi-api-key": apiKey,
        accept: "application/json",
      },
      body: form,
    };
  } else {
    url =
      type === "openai"
        ? "https://api.openai.com/v1/audio/transcriptions"
        : "https://api.groq.com/openai/v1/audio/transcriptions";
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(bytes)], { type: mimeType }),
      filename,
    );
    form.append("model", effectiveModel);
    form.append("response_format", "json");
    init = {
      method: "POST",
      redirect: "error",
      signal: bounded,
      headers: {
        authorization: `Bearer ${apiKey}`,
        accept: "application/json",
      },
      body: form,
    };
  }

  try {
    const response = await transport(url, init);
    if (!response.ok) {
      if (type === "gemini" && response.status === 400 && response.body) {
        if (geminiInvalidApiKey(await readBody(response)))
          throw new Fault("audio_provider_auth_failed", 502);
      } else await response.body?.cancel();
      if (response.status === 401 || response.status === 403)
        throw new Fault("audio_provider_auth_failed", 502);
      if (response.status === 429)
        throw new Fault("audio_provider_rate_limited", 502);
      if (response.status === 413) throw new Fault("attachment_too_large", 400);
      if ([400, 415, 422].includes(response.status))
        throw new Fault("audio_invalid", 400);
      throw new Fault("audio_transcription_failed", 502);
    }
    const raw = await readBody(response);
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Fault("audio_transcription_failed", 502);
    }
    let text: unknown;
    let confidence: unknown;
    if (type === "gemini") {
      text = geminiTranscript(data);
    } else if (type === "deepgram") {
      const dg = data as {
        results?: {
          channels?: {
            alternatives?: { transcript?: unknown; confidence?: unknown }[];
          }[];
        };
      };
      const alternative = dg?.results?.channels?.[0]?.alternatives?.[0];
      text = alternative?.transcript;
      confidence = alternative?.confidence;
    } else {
      text = (data as { text?: unknown })?.text;
    }
    requireThat(typeof text === "string", "audio_transcription_failed", 502);
    const trimmed = text.trim();
    requireThat(trimmed.length > 0, "audio_no_speech", 400);
    requireThat(
      typeof confidence !== "number" ||
        !Number.isFinite(confidence) ||
        confidence >= 0.65,
      "audio_low_confidence",
      400,
    );
    return trimmed;
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Fault) throw error;
    throw new Fault(
      bounded.aborted
        ? "audio_transcription_timeout"
        : "audio_transcription_failed",
      502,
    );
  }
}
