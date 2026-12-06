# Built-in online voice transcription

Telo transcribes Telegram voice notes, audio messages, and audio files sent as
documents using online speech-to-text API providers configured in **Model settings**
(`/admin/model`). This replaces the previous local Qwen3-ASR plugin and Python
runtime.

## Providers and configuration

Deployment operators manage transcription providers in **Model settings → Transcription
providers** (`/api/admin/operator/transcription-providers`) and select a
provider in **Workspace settings → Bot chat model → Edit**
(`chatModel.transcriptionProviderId`):

| Provider | Endpoint | Auth | Default model |
| --- | --- | --- | --- |
| **OpenAI** (`openai`) | `POST https://api.openai.com/v1/audio/transcriptions` | `Authorization: Bearer <key>` | `gpt-4o-mini-transcribe` |
| **Groq** (`groq`) | `POST https://api.groq.com/openai/v1/audio/transcriptions` | `Authorization: Bearer <key>` | `whisper-large-v3-turbo` |
| **Deepgram** (`deepgram`) | `POST https://api.deepgram.com/v1/listen` | `Authorization: Token <key>` | `nova-3` |
| **ElevenLabs** (`elevenlabs`) | `POST https://api.elevenlabs.io/v1/speech-to-text` | `xi-api-key: <key>` | `scribe_v2` |
| **Gemini** (`gemini`) | `POST https://generativelanguage.googleapis.com/v1beta/interactions` | `x-goog-api-key: <key>` | `gemini-3.5-transcribe` |

- Each provider record is operator-scoped, stores an AES-GCM encrypted
  write-only API key (never returned in API responses), and supports an optional
  model override.
- Removing a provider is blocked (`transcription_provider_in_use`, HTTP 409)
  while any active workspace selects it.
- Legacy links to `/admin/plugins/transcription` redirect to `/admin/model`.
- No Python, PyTorch, FFmpeg, or local model volume is required.

Deepgram's `nova-3` and `nova-3-general` use `language=multi` with smart
formatting. Other model overrides retain `detect_language=true` and smart
formatting. These two language options are not sent together because Deepgram
gives detection precedence over an explicit language. See the
[incident investigation](../../postmortem/2026-12-06-deepgram-voice-language-detection.md).

Gemini sends inline audio as a single, non-streaming interaction with
`store: false` and verbatim transcription. It uses automatic language detection
and extracts only text from completed model output steps. It does not pass
chat history, use the Live API or require a Files API upload. The selected
provider uses its own Gemini API key, separate from the chat model and Google
Workspace connection. See [Google's transcription guide](https://aistudio.google.com/docs/transcribe)
and the [Interactions API reference](https://aistudio.google.com/api-reference/interactions-api).

## Input, authorization and retention

The guarded Telegram attachment loader recognizes native voice/audio messages
and audio documents (`.ogg`, `.opus`, `.mp3`, `.m4a`, `.wav`, `.flac`, `.webm`,
`.aac`). When no transcription provider is selected for the workspace, audio is
rejected (`audio_plugin_disabled`) before downloading from Telegram.

- Existing attachment limits apply: up to 5 MiB per file, four attachments and
  10 MiB combined per request.
- Audio format and MIME type are inferred from attachment metadata or magic
  bytes so Telegram Ogg Opus voice notes work directly across the supported APIs.
- Chat runs and coding task requirements pin the workspace's transcription
  provider (`TranscriptionPin`) and re-verify both workspace configuration and
  provider version before and after calling the upstream API. Reconfiguring or
  disabling transcription during an in-flight request fences the result
  (`run_revoked`).
- Successful transcripts use a bounded 32-entry in-memory cache scoped by
  tenant, provider ID/version, chat model revision, and audio SHA-256 digest,
  expiring after five minutes or the workspace retention limit, whichever is
  shorter.
- Upstream failures are classified into safe user-facing error codes
  (`audio_provider_auth_failed`, `audio_provider_rate_limited`,
  `audio_transcription_timeout`, `audio_invalid`, `audio_no_speech`,
  `audio_transcription_failed`) without exposing credentials or raw upstream
  exceptions.
