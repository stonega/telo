# Deepgram voice language detection (2026-12-06)

A Telegram private voice request reached Deepgram but produced an empty
transcript. Telo recorded `audio_no_speech` and stopped before the chat model.
An earlier attempt with no selected provider failed independently with
`audio_plugin_disabled`.

The affected recording downloaded and decoded as mono Ogg Opus at 48 kHz.
It was about 12.6 seconds long, with the last 9.2 seconds below −40 dB.
The original was not submitted to Deepgram again. Its detected language is
unknown because the provider response was not retained.

Using the configured provider and synthetic Mandarin Ogg Opus input, the
previous request options returned empty transcripts for short and long
samples after detecting German and English. The padded short sample was
detected as English. Sending `language=multi` instead recognized Mandarin
and returned text for both the short sample and the same sample followed by
9.2 seconds of silence. Silence trimming was not required to recover the
synthetic sample. This reproduces the failure family without claiming to
know which language Deepgram selected for the original recording.

Telo now requests the multilingual Nova-3 model for `nova-3` and
`nova-3-general`. Other model overrides keep their existing behavior. No
request retries, audio transformations, configuration changes, or migrations
are needed. The integration regression exercises the Telegram ingest,
transcription, and chat delivery path with an upstream stub that returns an
empty transcript when the previous options are used for Mandarin.

See [Nova-3 language prompting](https://developers.deepgram.com/docs/nova-3-language-prompting)
and [language parameter precedence](https://developers.deepgram.com/docs/language-detection#interaction-with-language-query-parameter).

The fix was deployed and verified at 09:56:34 UTC in bundle
`1796550532251-1617437313` from commit `46d6d9f`. The selected provider and its
credentials were preserved. The original run was not retried. See the
[rollout record](../docs/implementation/implementation-status.md#workspace-model-settings-and-multilingual-voice-deployed-2026-12-06)
for validation and the remaining native Telegram check.
