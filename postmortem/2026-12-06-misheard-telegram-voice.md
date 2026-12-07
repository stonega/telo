# Misheard Telegram voice note retrieved unrelated history — 2026-12-06

## What happened

A four-second native Telegram voice note in a new Topic reached the running
`20cb9ad` deployment. The member confirmed it was a short Mandarin weather
question. The recorded current speech transcript was in Persian, as was the
answer. This was a new voice note with a nonempty transcript, not a bare text
retry or a disabled transcription provider. The exact provider response from
the live incident was not retained.

The run had a long-term memory index and called `query_chat_history` across the
member's unrelated Topics. `read_chat_context` then returned those newly retrieved
sources along with the current conversation. The reply mentioned unrelated
repository work. The run made only history reads and started no development task.

## Correction

For private audio, supported Telegram language tags become soft Nova-3 hints.
Recent retained, member-authored text can add a Mandarin hint. No message text is
sent to the transcription provider, and cached results are scoped to their hints.
The adapter rejects low-confidence Deepgram results with `audio_low_confidence`
before sending a current automatic voice request to the chat model. High confidence
and a language hint are not guarantees of an accurate transcript. See
[Deepgram language prompting](https://developers.deepgram.com/docs/nova-3-language-prompting)
and [confidence limits](https://developers.deepgram.com/docs/confidence).

With synthesized Mandarin weather phrases, the live endpoint acknowledged
`en` and `zh` hints. The approximately four-second sample gave no transcript
with or without hints. A fixed Mandarin probe on that sample returned low
confidence and was rejected. A longer sample about the weather was recognized
as Mandarin both with and without hints. These checks did not replay the
member's recording and do not establish that another short clip will be
recognized accurately.

## Authorized original-file comparison

Telegram's Bot API returned the original 21,582-byte Ogg recording. Deepgram
reported a duration of 4.28 seconds. The existing multilingual request and the
candidate `en` plus `zh` language hints both returned Persian, with confidence
0.7725. This clears the candidate's low-confidence threshold and reproduces
the reported failure. Explicit Mandarin (`language=zh`) recognized the
weather question with confidence 0.9854. This verified that this file is
downloadable and that fixing the recognition language changes the result.
It did not run the chat model, send a Telegram message, or change the live
provider configuration. The current hinted candidate is not enough for this
recording. An explicit Mandarin option is the next correction to consider.

The production composition regression verifies that the uncertain transcript
does not reach the chat model even when it is nonempty. Conversation and memory
policy are unchanged: after a reliable transcription, a spoken request can use
retained history with its normal authorization. Voice sent during an active
response can still join that conversation.
