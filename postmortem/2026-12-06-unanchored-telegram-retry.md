# Unanchored Telegram retry recalled an unrelated task — 2026-12-06

## Impact and cause

A voice note in a private Topic failed with `audio_plugin_disabled` before the
chat model ran. Telegram received the failure notice, but the notice was not an
assistant turn in the next model's retained conversation. The member's follow-up
“try again” had no retained reply anchor and entered the ordinary model path.
The earlier recording was processed as historical attachment reference, not as
the current request. Cross-Topic memory and history included unrelated repository
work, which the model used to infer the wrong task. Authorization rejected the
resulting handoffs. No development task, branch or pull request was created.

The incoming retry and history selection were equivalent in a synthetic replay
on `2cd84eb`, `1d82d68` and `0a2acc7`. The December 6 worker and database polling
optimizations did not introduce the behavior. The missing boundary was in
Telegram ingress: an underspecified retry fell through to ordinary generation
even though the earlier failure was already stored.

## Correction and regression

Private bare retries now resolve a retained same-chat reply or the latest
request in the current native Topic, within the selected workspace, bot and
actor. A known transcription failure yields guidance to resend the audio or
type the request. If the target is unclear, the bot asks for clarification.
The retry cannot queue a model run, download earlier audio or recall tasks from
another Topic. Dedicated Browser resume handling keeps precedence.

The PostgreSQL regression sends a failed voice note through normal ingress and
the executor, enables a transcription provider and sends “try again” with an
unavailable reply anchor while unrelated cross-Topic memory is present. It checks
one same-Topic Telegram delivery, duplicate-event handling, no new model run or
request source, and zero model, download and transcription calls. Focused tests
cover anchor precedence, retention, membership, Topic and bot isolation.
