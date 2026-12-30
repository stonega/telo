# Telegram widgets

Telo supports Bot API 10.4's `sendWidget` for self-contained static or interactive
HTML in private assistant conversations and scheduled private answers, including
private Topics. The default-enabled **Telegram widgets** preset supplies
instructions and a rendering guide through `load_skill`. Existing workspaces
receive the preset on read, with a stable workspace-local ID, and persist it on
their next change. Existing slug collisions, disablement and full catalogs are
preserved; existing run pins do not gain new grants. New workspaces include it
with the other starter presets.

Interactive and scheduled prompts favor a snapshot for weather forecasts,
agendas, daily digests, usage, project metrics and other related facts. The
assistant decides from the conversation. Comparisons, trends and charts
show the key values immediately. Only an explicit request for interaction
should result in local controls. No keyword routing or additional
approval is involved. Greetings, simple facts, acknowledgements, routine status
updates and text-only requests use text. The main prompt includes this guidance
only for an authorized run with a matching private bot thread or active saved
private workflow destination and a pinned widget skill granting both the tool
and its guide. The guide is loaded on demand for custom HTML.

On workspace reads, unchanged application-owned November 10, 11, 12 and 24
presets receive a new immutable published snapshot and a revision increment.
Telo preserves IDs and enabled states even when the catalog is full. Existing
run and workflow pins stay immutable. Future unpinned requests use the latest
enabled snapshot. Custom slug collisions,
changed instructions, imported/conversation-created skills, archived records
and deleting workspaces are not upgraded. Repeated reads are idempotent, and the
snapshot is persisted on the next workspace change.

The skill's Markdown and supporting guide are bundled into
`dist/telegram-widgets` by the build. No external dependency, service lookup or
BotFather setup is needed. Registration is local; the production startup fixture
includes the tool and preset for owners and ordinary members even when unrelated
integrations are unavailable.

## Execution and delivery

`send_telegram_widget` requires a standalone plain-text `caption` and one of two
payloads.

- `card` accepts a short `title`, headline `value`, optional `context` and `detail`,
  up to four `rows` of `label` and `value`, and an optional `weather` icon
  (`sun`, `cloud`, `rain`, `snow` or `storm`). Telo escapes all text, selects
  fixed inline artwork and renders responsive, theme-aware HTML without script
  or external requests. The model can use this path directly.
- `html` accepts custom visuals, comparisons or local controls and optional
  `width` and `height`. The pinned guide leads with a static chart and covers
  a calculator separately for explicitly requested interaction.

Application state binds the actor, bot, chat, private Topic and reply. A
pinned enabled skill must grant the tool. Interactive runs require a matching
private bot thread. Scheduled runs require the current active workflow version,
owner and exact saved private chat/Topic. They do not create or join conversation
threads. Their first staged widget binds the current
deployment bot, which is rechecked on replay, revision, publication and
delivery. Groups cannot use widgets. Local audience, thread and workflow
failures use distinct Telo policy codes; they are not evidence of a Telegram
API rejection. The application validates UTF-8 HTML bytes (32,768), zlib level-9
bytes (4,096), NUL exclusion, caption length (1,024) and dimensions. Telegram's
compressor may differ at the boundary; a server rejection still follows the safe
text fallback path.

New private workflow occurrences also pin the latest enabled built-in widget
preset alongside their selected procedure, if any. Selecting the widget preset
explicitly retains the workflow's exact version without a duplicate pin.
Disabled, archived, missing and custom slug collisions are not implicitly
granted. Existing workflow versions and already-created run pins remain
unchanged; future occurrences of an existing active schedule gain presentation
support without recreating the schedule. Application guidance supersedes the
obsolete schedule restriction in older pinned widget instructions. Free-form
workflows retain their implicit cost-query permission.

One widget is staged per run. Identical calls are idempotent; changed arguments
for the same call ID conflict. A new call can revise the staged presentation;
replaying an older call never replaces the revision. New live input suppresses a
stale presentation until revised for that message. Staging has no external
effect. Only successful answers publish. Partial, failed, cancelled,
approval-waiting, silent mission, suppressed watcher, workflow confirmation and
Codex handoff outcomes do not publish a widget. The watcher decision and
cooldown check run before publication.

For a short answer, a single `run:RUN_ID:result` delivery carries the staged
widget and the final sanitized answer as its caption. This preserves the normal
reply identity for Stop, history and follow-ups. The assistant is instructed to
finish with its plain caption. If it rephrases the answer, Telo uses that final
text, renders Markdown emphasis and links as Telegram entities and keeps any
missing caption URLs and source IDs. The thread notice, if present, stays with
the answer. If this would exceed 1,024 characters, a separate `run:RUN_ID:widget`
carries the original caption alongside the complete rich answer. Older queued
widget deliveries retain their original identity and payload checks.

Delivery rechecks membership, retained sources, skill grants, source
permissions, workspace/deployment pause, current bot and exact staged payload
before sending. The bot sends `allow_queries:false`, `is_shared:false`,
`protect_content:true`, with the caption below the widget. Rate limits honor
retry hints, up to five attempts. A confirmed widget rejection switches the
same delivery to protected `sendMessage` in the same Topic. Plain answers use
a native block quote. Formatted answers keep their entities. Runtime events
`telegram_widget_sent` and `telegram_widget_rejected` distinguish API acceptance
from fallback with workspace and run IDs, without logging content. Acceptance
does not establish that the client drew the card.
Unknown outcomes and interrupted sends remain
`delivery_unknown`: no retry or fallback that could duplicate the message.
Private Browser HTML is encrypted with run/delivery content; source erasure and
retention remove staged HTML.

## Supported scope and verification

Controls can change local calculations or views. Bot queries, mutable server
state, shared widgets, inline mode, wallet operations and widget-authorized
writes are outside this implementation. No widget update subscriptions are
installed. These are distinct from Telegram's broader platform support.

Deterministic coverage checks ingress, executor, staging and delivery with fake
Telegram/model transports, plus grants, duplicate events/calls, tenant/Topic/bot
boundaries, source removal, retries, uncertainty, encryption and preset
upgrades. Production-path regressions dispatch due private workflows with and
without Topics, load the guide and stage through Executor, restart Store and
deliver once. They cover selected skills, duplicate dispatch/execution, workflow
changes, bot rotation, caption fallback in the same Topic and uncertain sends.
Prompt coverage checks private eligibility, current grants,
text-only/simple-answer guidance and on-demand rendering instructions.
Production Store coverage checks upgrade persistence and unchanged old pins;
ingress/executor coverage uses an ordinary cost question without an explicit
widget request. Fake transports verify prompt wiring, tool execution and
delivery decisions. Browser coverage exercises the static chart, calculator,
forecast, build summary, maximum length rows and minimal card at 320/430px
in light/dark, plus the saved preset at desktop/mobile widths. A browser does
not emulate Telegram's restricted rendering profile.
Native desktop/mobile Telegram behavior and real-model output quality remain
staging checks. See the [runnable conversation
examples](../../examples/telegram-widgets.md).

Sources checked December 30, 2026: [Bot API 10.4 changelog](https://core.telegram.org/bots/api-changelog#november-9-2026),
[widget profile and design guide](https://core.telegram.org/bots/widgets),
[sendWidget](https://core.telegram.org/bots/api#sendwidget).
