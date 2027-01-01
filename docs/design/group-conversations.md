# Group conversations and natural follow-ups

Implemented locally, 2026-09-22. Live Telegram/model acceptance remains a deployment
check. This extends [Topic memory](private-threads.md) to interactive group requests.

## Repository feedback groups

A workspace manager can select any set of active connected GitHub
repositories in the group Edit dialog. The list applies equally across Topics.
Existing single bindings retain their original target. Personal repository
selections cannot override this list. A single bound repository is implicit.
With multiple bindings, the human must identify one target before a new write.
Continuations retain the existing task target. Ambiguous matches and explicit
outside targets block writes. Reordering the same set leaves its revision intact.

The group snapshot records the bot, installation and connection revision,
the binding revision and the identity, visibility and revision of every allowed target.
A stale entry disables the list until repaired. Repository discovery, metadata
and connected reference reads respect this scope. Issue and PR proposals must
also match the selected target before autonomy evaluation and again before
dispatch. Implementation still requires active workspace membership
and the requester's current verified GitHub write access. A private repository requires explicit
binding and current verified GitHub read access for interactive repository
queries. [Write-only issue intake](access-control.md#write-only-group-feedback)
does not require an account or expose private repository data. The editor
warns that all group participants can see replies. Ordinary group traffic retains the existing
addressing rules and does not automatically start coding work.

Actionable bug reports and feature requests ask the bot to check and implement
a justified change unless the person asks only for analysis. They use read-only
Codex intake to investigate the repository and assess correctness, security,
privacy, destructive effects and
fit with the reported problem. A structured assessment must explicitly allow the
current input revision before implementation or publication authority is granted.
Harmful or clearly counterproductive suggestions are rejected with a reason;
uncertain risks require a consequential clarification. Missing, malformed or stale
assessments cannot pass. Answers and later requirements repeat this check. This is
a model-assisted review, not proof that every unsafe suggestion will be detected.

Changing/removing the binding, relinking the group, replacing the bot or GitHub
connection, or changing/removing the target fences earlier work. Binding never
authorizes merging, deployment or another repository. Verified changes follow the
existing checked PR publication flow and human merge approval.

### Acceptance and UI scope

The saved group row lists the bound repositories alphabetically as text.
The existing Edit modal owns selection, search, removal, the group instruction
and delegation. Drafts survive failed saves and pending requests prevent
duplicate submission and dismissal.
The shared checkbox, modal, toast and spacing rules apply. Verify desktop/mobile,
both themes, unavailable repository/loading/error states, saved summaries and edits.

## Conversation identity

An ordinary human sender is identified by Telegram `from.id`, never by display name
or username. Anonymous administrators and messages sent on behalf of a channel
(`sender_chat`) cannot identify a person reliably and do not start assistant runs.

Each workspace/bot/group/native-Topic/user resumes its most recent interactive
conversation. Groups without Topics use topic zero. A and B can discuss different
subjects without their short follow-ups being routed to whoever spoke last.
Clear new subjects within a conversation are recorded internally without a prompt
to create or switch conversations. No New/Recent conversation UI is added.

Replying to a confirmed, retained bot answer in the same group/topic/bot joins its
conversation and records the sender as a participant. Subsequent requests from
that participant continue it. The original participant can continue too. Cross-topic,
cross-bot, expired and unknown anchors cannot switch the current conversation.
Message content alone does not silently change thread membership: the model can
retrieve related public discussions when interpreting an explicitly addressed ask.

Context contains that conversation's retained user/assistant messages in execution
order, with speaker IDs (plus a tail runtime-context map of saved member display
names/usernames for participating speakers, treated as display metadata only while
keeping numeric IDs as canonical identity and preserving the prompt-cache prefix). It
does not automatically mix all group messages into every answer. `query_chat_history`
can retrieve retained conversations from the same group/topic/bot, including other
participants' public discussions, as well as collected ordinary group messages in
that same group/topic when group message collection is enabled (unless filtered by
`threadId`, `discussionId`, or `includeGroupMessages: false`). It cannot retrieve
private chats or other topics. Private retrieval remains restricted to the requesting
user's private history. Every tool still checks current workspace access.

Manual `/recap` and scheduled workflows retain group coverage and existing workflow
permissions; they do not become a participant's interactive thread. Use Reply or an
explicit ask to discuss their answers. Existing legacy group runs remain unchanged;
new interactive Telegram requests establish the new thread mapping.

Explicitly addressed messages from the same actor can join their active Pi run at
the next turn boundary, with one final answer incorporating the new input. They
do not absorb another participant's request. Already queued turns retain their
ordering, and unaddressed messages still follow the candidate rules below. Interactive
group answers default to a native Telegram reply to the triggering message so replies
stay anchored in busy groups; explicit citations can instead target another retained
human message from this bot/group/Topic. When a group member replies to another
participant's ordinary message and addresses the bot, the replied-to message's text
and supported attachments are included as untrusted reference material (skipping the
bot's own messages and empty forum-topic service messages) without granting the
original sender any workspace permissions.

## Forwarded reference messages

A human's forwarded text, caption, photo or document can supply reference material
for their latest directed interactive request in the same bot/group/topic. The
forward must be received within one minute of that request, from the same active
workspace member. This also works while the request is queued or running; the
forward becomes a separate ordered candidate without changing an in-flight run.
The existing tool-free classification must accept the forward as related to that
request before the assistant answers. A forward alone, an unrelated forward,
automatic channel forwards, closed attention, cancelled requests and stale or
missing sources cannot open this path. Further unaddressed messages while a
candidate is pending do not start more candidates.

Telegram forward origin and original text remain quoted reference data. Original
authors, mentions and command entities cannot impersonate the forwarding member
or execute application controls. The member who forwards the message remains the
authorized actor. An explicit ask replying to a forwarded message can include its
text and supported attachments even when ordinary collection did not retain it.
Telegram must deliver the forward or the reply payload; old history is not fetched.

The worker finishes the earlier request before assessing the forward. An answer
already in flight may therefore arrive before the forward is processed. The
one-minute input window and five-minute candidate expiry are application policies.

## Automatic reply decision

The first interaction remains an explicit command, mention or reply to the bot.
An ordinary unaddressed text message is only a candidate when all of the following hold:

- The sender is an authorized human in an active, linked group.
- Their most recent interactive run in this bot/group/topic has a retained answer
  and a confirmed final delivery. A teammate's answer cannot open their window.
- The answer finished within five minutes; the incoming Telegram timestamp is
  recent and not before that answer (allowing Telegram's one-second precision).
- The message contains at most 500 characters of nonempty text or media caption and
  has no reply, mention, text-mention entity, or command directed elsewhere. When
  media attachments accompany the caption, their attachment metadata is included for
  classification and the attachments stay attached if accepted.

Time and length are conservative application defaults, not Telegram limits. The
window uses answer completion time; delayed deliveries do not extend it. While a
candidate or another answer is pending, additional plain messages do not start more
model calls. Explicitly addressed requests continue through the normal queue.

Each candidate receives one bounded tool-free Pi classification, using the optional
workspace group follow-up model (or the configured chat model when unset), the actor,
up to six recent conversation excerpts, and the current message.
Only the exact verdict `REPLY` enters normal answering. `IGNORE`, malformed output,
uncertainty and classifier failures remain silent. The classifier is instructed to
recognize semantic continuations across languages, not just a list of keywords.
It has no tools, extension hooks, approvals, previews or ability to answer the group.

Messages addressed to teammates/other bots and non-conversation control commands
close that user's attention window. This also invalidates a pending classifier's
anchor. An ignored candidate closes the window until another explicit interaction.
When the bot is clearly addressed, it resolves ordinary ambiguity from the
conversation or a reasonable low-risk assumption. It asks only when essential
information is missing and the answer or action would otherwise be materially
incorrect or unsafe. Ambiguity about whether it is addressed stays silent.

## Persistence, budget and retention

Ingress deduplication, workspace locking, per-thread execution order and outbox
delivery are reused. Candidates are runs with a separate classification checkpoint;
completed verdicts can be recovered without another provider call. The main prompt
and execution transcript never include the classification transcript.

Classification shares configured dollar budgets, deadline, cancellation, permissions
and fencing with the eventual answer. Its tool-free verdict uses one model call;
there is no workspace model-call quota to prevent the eventual answer. Unknown
provider outcomes remain reserved and are not replayed.
Source hashes include speaker identity; edits, removal or revoked access stop stale
classification. Failure before acceptance does not send an error message to the group.

Candidates are temporarily persisted for durable processing. On ignore/failure their
task, source snapshots and classifier transcript are cleared, leaving accounting
metadata. Their original message is removed unless ordinary group collection is
enabled; collected originals stay unthreaded and are not marked directed. Expired
or cancelled candidates are also cleared by maintenance. Accepted follow-ups become
directed conversation messages. Unrelated group traffic is not persistently collected
without the collection setting. Linking or relinking enables collection by default
and records the verified group administrator and time; an explicit opt-out stops
ordinary collection while directed requests continue. Telegram visibility remains
independent. Workspace deletion removes all derived state.

The existing discussion tools, fixed summaries, threshold compaction, source retention
and stable hashed workspace/thread cache key apply to group threads, including topic
zero. Actor/request metadata stays at the end of the prompt. Joining participants
does not rewrite prior messages or the system prompt. Classification uses its own
run cache identity and consumes one extra model call for a candidate, not every group
message. Compaction preserves speaker attribution. Adding speaker identity to memory
hashes invalidates summaries made under the earlier hash format; original retained
messages remain usable and can be summarized again.

## Telegram prerequisite and validation

The bot must actually receive ordinary group messages: disable privacy mode in
BotFather and re-add the bot, or use a bot that is already a group administrator.
Enabling Topics alone does not change message visibility. No code path fetches old
Telegram history, changes BotFather settings or promotes the bot. See the official
[privacy-mode documentation](https://core.telegram.org/bots/features#privacy-mode)
and [Message identity fields](https://core.telegram.org/bots/api#message), checked
2026-09-22. Context7 was quota-limited; the privacy documentation was read directly.

Deterministic tests exercise routing, participants, privacy boundaries, prefix reuse,
discussion tools, compaction, deduplication, checkpoints, budgets and quiet failure.
These establish application behavior; they do not measure real classifier precision,
summary fidelity or provider cache hit rates. See [examples](../../examples/group-conversations.md).
