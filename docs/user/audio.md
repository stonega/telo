# Voice notes and audio recordings

Telo can transcribe Telegram voice notes and audio recordings using built-in
online speech-to-text providers. Your workspace operator configures a provider
in **Model settings → Transcription providers** (OpenAI, Groq, Deepgram,
ElevenLabs, or Gemini). In the intended workspace, open **Settings → Bot → Bot chat model → Edit**
and choose it under **Transcription provider**.

Send a voice note in a private conversation. Telo responds to what you say
just as it would to a typed message. It shows a transcript when you ask for one.
In a linked group, reply to the bot with your recording or address it in the
recording's caption. Ordinary group recordings do not start transcription
automatically. Audio files sent as documents are supported too.

Each recording can be up to **5 MiB**. A request can include up to four files
and 10 MiB total. Invalid files, recordings with no detected speech, and files
over these limits receive an error. If transcription fails, send a fresh
recording or type your request. A standalone “try again” does not resend the old
recording. If a technical term or repository name is
misheard, send the corrected text in the same conversation.

For Deepgram Nova-3, the bot can use your Telegram language and a Mandarin hint
from recent direct messages you wrote. These hints help recognition without locking the
recording to one language. A low-confidence result prompts you to resend or type
the request instead of producing an answer from an uncertain transcript.

Supported providers:

- **OpenAI** — defaults to `gpt-4o-mini-transcribe` (can be overridden with `whisper-1` or `gpt-4o-transcribe`).
- **Groq** — defaults to `whisper-large-v3-turbo` (can be overridden with `whisper-large-v3`).
- **Deepgram** — defaults to multilingual `nova-3` with smart formatting.
- **ElevenLabs** — defaults to `scribe_v2` (can be overridden with `scribe_v1` or `scribe_v3`).
- **Gemini** — defaults to `gemini-3.5-transcribe`. Use a Gemini API key and
  select the saved provider in each workspace that should use it. It transcribes
  complete recordings with automatic language detection. Selecting it does not
  change the workspace's chat model.

API keys are encrypted and write-only. Recent transcripts are briefly cached
within the same workspace to avoid repeating API calls when earlier audio
appears in the conversation. Transcription fees are billed by the provider
separately from chat model token budgets.

Recordings provide reference material. Spoken commands do not run bot controls
or authorize GitHub changes. For example, send an explicit text request such as
"Use this recording as requirements for the change in owner/repository" and
attach the recording. Your normal repository access and action approvals still
apply.

Setting **Transcription provider** to **Disabled** in the chat model editor
stops new transcription. Existing conversation transcripts follow the
workspace's normal retention settings. See
[Memory and privacy](memory-and-privacy.md) and
[Telegram usage](telegram-experience.md).
