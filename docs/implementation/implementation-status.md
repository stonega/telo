# Implementation evidence

## Group issue intake without workspace membership (2027-01-01)

This local change extends the group settings work below. An authenticated
participant in a linked group can file an issue against a bound repository
without being enrolled. The dedicated route parses explicit, directed English
and Chinese requests and accepts a typed issue shortcut. No command menu is
registered. The agent, member approval flow, repository reads and coding
permissions are unchanged. See [guest feedback](../user/groups.md#submit-feedback-without-a-workspace-account)
and the [fixture scenario](../../examples/telegram-group-feedback.md#guest-feedback-in-a-disposable-group).

A delivered review is tied to its actor, bot, chat, Topic, message and binding.
Confirmation and dispatch verify Telegram membership. The approved payload
uses the normal GitHub issue worker, including a committed reservation before
the single POST. The result stays in the originating Topic. Private repository
receipts omit the URL. The guest path requires approval even in Full auto.

Draft limits are three per actor and 20 per group in ten minutes, plus a
single live review per person per group. Notices are separately throttled.
A 24-hour check matches normalized title and body within a repository and
group at proposal and confirmation. Rejected, cancelled and failed requests
can be resubmitted. Uncertain writes are never automatically retried.

The 17 GitHub issue integration tests cover the production ingress, Telegram
delivery worker and GitHub App client with simulated transports. They include
wrong actors, duplicate callbacks, concurrent identical reports, stale scope
during token minting, departure, expiry, cancellation, inaccessible targets,
private receipts and rate limits. Live Telegram rendering, roles and GitHub
writes remain unverified.

On the working tree based on `d88519a41130ba31ab8f82471ccfb9be82e2ea42`,
Biome reported nine existing warnings. Typecheck, build and the offline runtime
contract passed. Bun passed 2,034 tests in 215 files with nine optional container
tests skipped on an isolated PostgreSQL 17 instance.

Browser selection covered the 15 suites listed below plus `access-links`,
`telegram-bot-settings`, `telegram-widgets` and `github-notifications` for the
shared access and delivery paths. The first run passed 195 of 199 tests. Four
invite tests froze the browser clock before the lazy Members route mounted.
After the fixture change, all ten invite tests passed on rerun. The other 189
passed cases used unchanged code and fixtures. The remaining browser suites
were outside the selection. No application release or deployment was performed.

## Group permissions and multiple repositories (2027-01-01)

The local working tree starts from verified `d88519a41130ba31ab8f82471ccfb9be82e2ea42`
(the group introduction checks below). No new release or deployment is included.

- Group membership updates revoke work for the affected actor and destination.
  Workspace roles and the workspace membership version are unchanged. Removing
  the bot deactivates the group. A confirmed rejoin permits new requests.
- Group repositories form an unordered set of connected public and private
  targets. Existing single bindings remain readable. The application imposes
  no additional count limit. A new multi-repository write requires an explicit
  target. Lookup, metadata, connected code sources, coding tasks, issue and PR
  actions and scheduled source checks use the group scope. Private targets
  require current linked GitHub access. Replies are visible to the entire group.
- Admin can save or clear the default group instruction independently of
  repository availability. Delegation starts off. When enabled for a group,
  current Telegram owners and administrators with active workspace membership
  may confirm instruction and collection changes. Group instructions apply to
  interactive conversations. Global skill publication requires a workspace
  owner or admin, including for background extraction.

The [user guide](../user/groups.md#edit-the-default-group-instruction) and
[HTTP example](../../examples/telegram-group-feedback.md) cover the settings.
The tests exercise duplicate updates, departure during pause, role loss between
proposal and confirmation, stale revisions, wrong actors and Topics, automatic
issue dispatch, scope collisions, private repository access and revocation,
legacy single bindings, a 25-repository set, order-independent routing and
the instruction editor with no GitHub repositories. Private group reports
still require an active workspace owner or admin.

Biome passed with nine existing warnings. Typecheck, build and the offline
Node runtime contract passed. The full Bun 1.4.4 run used a separate PostgreSQL
17 instance over a Unix socket. Across 215 files, 2,026 tests passed and nine
optional container cases were skipped. The process exited cleanly.

The final Chromium run passed all 166 selected cases across 15 suites without
reusing prior results. The selection covers group navigation (`group-links`,
`group-repository`, `groups-members`, `workspace-pause`), repository access and
summaries (`github-members`, `github-plugin-permissions`, `github-repository-sync`,
`repository-cards`), skill consumers (`github-skills`, `preset-skills`,
`skill-management`, `skill-classification`) and workflow and run history
(`team-workflows`, `runs`, `threads`). The workspace pause test now checks
the operator sidebar sequence recorded in the December UI rules. No navigation
behavior changed. At 1280px and 390px, screenshot review included the group
summary, default instruction, repository checklist, loading, empty list,
unavailable binding, load and save errors and
pending controls. The rest of the browser suite and live Telegram, GitHub and
model behavior remain unverified.

## Group introductions and workspace instructions (2027-01-01)

A group introduction led the assistant to propose a workspace instruction
for an ordinary member. The service returned `access_denied` before creating
an approval. The local worker now omits `propose_instruction` and the
`manage_telegram` remember action for group members without the required
role. Both paths check current eligibility before cached reuse. Group guidance
asks for a short acknowledgement of an introduction and directs explicit
binding requests to [Repository feedback](../user/groups.md#bind-a-repository-for-feedback).
Repository selection, workspace roles and approval requirements are unchanged.

The local working tree on verified baseline `90bcfde147abd55f696f6f4082c7c65cc2b2ec69`
includes the tool selection changes below. With PostgreSQL 17, 2,015 tests
passed and nine opt-in container cases were skipped. The new fixtures cover
mention routing, available tools, denial, duplicate requests, approval and
role revocation. Typecheck, build and the Node runtime contract passed.
Biome reported nine existing warnings.

All 92 selected Chromium cases passed without reusing earlier results.
`group-links`, `groups-members` and `group-repository` cover the related
panel controls. `threads` and `runs` cover history and diagnostics.
`web-search`, `preset-skills` and `telegram-widgets` cover the other tool
selection changes. The remaining browser suites, live model wording and
native Telegram delivery of the fix were not tested. No deployment occurred.

## Tool selection and bounded references (2027-01-01)

Following the [Oppi article](https://huggingface.co/blog/harness-hub/introducing-oppi-a-pi-plugin-optimized-for-the-har),
Telo now uses the current run's skill grants, conversation scope and workflow
mode to select application tools before calling Pi. Routing instructions and
tool definitions refresh together after compaction or transcription. The
worker still checks current access inside each tool transaction, including
before cached reuse. Hiding the widget guide in an ineligible chat leaves
the saved skill versions intact.

Long [web pages](web-reader.md), delegated findings and reply references
keep the opening and ending within their existing 24,000, 6,000 and 2,000
character limits. An explicit marker identifies the missing middle. The
worker preserves the error flag on recovered web failures. Failed reads and
empty searches no longer count as evidence for an uncited chat summary.

The comparison of `8e6e033` against `90bcfde147abd55f696f6f4082c7c65cc2b2ec69` used
`workspace()` with actor 101, default skills, search disabled and a Telegram
reply target for interactive runs. The group schedules had no selected skill.
The counts include the system prompt and JSON for the application tools'
names, descriptions and parameters. They exclude conversation history,
other tool families and provider formatting. Token use, cost and model
success rates were not measured.

| Run | Application tools before → after | Characters before → after |
| --- | ---: | ---: |
| Private chat | 23 → 20 | 40,838 → 37,251 |
| Group chat | 23 → 17 | 41,149 → 28,531 |
| Group recap without a thread | 23 → 9 | 38,771 → 15,998 |
| Group schedule | 8 → 3 | 11,361 → 7,502 |
| Conditional group watcher | 8 → 4 | 11,597 → 8,383 |

With Bun 1.4.4, Node 22.22.3 and disposable PostgreSQL 17, 2,012 tests
passed and nine opt-in Docker cases were skipped. The checks included
grant revocation before cached reuse, recovery of an older failed read,
parallel success and failure ordering, and citation boundaries. Typecheck,
build and the Node runtime contract passed with zero external startup
calls. Biome reported nine existing warnings in the incident diagnostic.

The browser baseline was the verified Telegram information cards change at
`90bcfde` below. All 39 selected Chromium checks passed on the candidate.
`web-search` and `preset-skills` cover configuration and preset availability.
`telegram-widgets` and `runs` cover card rendering and run details. No prior
browser results were reused. Other browser journeys, live model responses,
external search services and native Telegram delivery remain unverified.

## Telegram information cards (2026-12-30)

Private chat and scheduled prompts now favor static cards for forecasts,
agendas, reports, costs and comparisons. Essential values appear without
interaction. Controls are reserved for explicit requests. A short answer and
its widget share one result delivery, including when Telegram rejects the
widget and the same intent switches to text. The worker records acceptance
and rejection separately. The [delivery details](telegram-widgets.md) cover
long explanations, silent watchers, sources and unknown outcomes.

With Bun 1.4.4, Node 22.22.3 and disposable PostgreSQL 17, the local suite
passed 2,005 tests with nine opt-in Docker cases skipped. Lint passed with
nine existing warnings. Typecheck, build and the runtime contract passed.
The four earlier bundled preset versions were also loaded from Git and
upgraded once each, preserving disabled state and old snapshots.

Browser baseline `41c71797982ae553fdeb97c4c90971521bfed51b` passed all 14
selected cases on a clean checkout. The local working tree passed 22 in
`telegram-widgets.e2e.ts` and `preset-skills.e2e.ts`. The former covers
rendered card content and sizing at 320px and 430px in both themes. The
latter covers the changed read-only preset and its enable/disable states at
375px and 1280px. No previous browser results were reused for the candidate.
The other browser journeys, native Telegram rendering, real model selection
and production delivery remain unverified.

## Conversational Telegram schedule confirmations (2026-12-30)

Telegram now confirms a content or format edit with a short reply about that
schedule. The optional `changeSummary` travels with the existing tool call and
stays out of the saved workflow definition. New schedules and timing changes
show when to expect a message here. The application uses Chinese or English
for its fallback text and preserves pause and conditional delivery notices.
Detailed execution previews remain in the panel.

On `41c71797982ae553fdeb97c4c90971521bfed51b` with only the schedule changes,
Bun 1.4.4 and a disposable PostgreSQL 17 instance passed 1,995 tests with
nine opt-in Docker cases skipped. Lint, typecheck, build and the Node runtime
contract passed. The Chinese weather report fixture checks one model call,
a versioned edit, one confirmation in the original Topic, cancellation of
stale output and a single next occurrence.

The clean baseline and the candidate each passed seven selected Chromium
checks from `team-workflows`, `threads` and `runs` covering upcoming times,
conversation history and run details. Two additional temporary Threads
fixtures showed the Chinese creation and edit replies at 1280px and 390px.
No earlier browser results were reused. Native Telegram rendering, live
model wording, the full browser suite and deployment remain unverified.

## GitHub App commit attribution (2026-12-30)

The shared publisher previously used an engine name as a GitHub noreply address.
GitHub attributed commit `17f6c40` to an unrelated account even though the
workspace App opened the PR. The [runner](codex-runner.md#lifecycle-and-recovery)
now uses the verified App bot for both author and committer. This applies to new
Antigravity and Codex commits, including Review Bot fixes. No history was rewritten.

Local verification on the working tree based on `f6f383ad86e1ba7e556c696dff8bec18eb7d9ae3`
used Bun 1.4.4, Node 22.22.3 and PostgreSQL 17. Both engines pushed to disposable
local Git repositories through the publication entrypoint. Tests checked the
resulting identities, App renames, mismatches, duplicate publication and token
isolation. The suite passed 1,991 tests with nine opt-in Docker tests skipped.
Lint (nine pre-existing warnings), typecheck, build, runtime contract and Code
Truth smoke passed.

For task status and failure messages, a fresh Chromium run on the clean baseline
passed six selected cases from `antigravity`, `coding-stop` and `codex-device`.
The same selection plus three new bot identity cases passed 9/9 after the build
finished. At 1280px and 390px both task tables showed the reason and recovery
without an active Stop action. No earlier results were reused. Other browser
flows, exact-image runner checks, live GitHub writes and deployment remain unverified.

## Refresh saved model provider catalogs (2026-12-22)

Model settings now offers a provider-specific Refresh models icon on each saved
model provider. `POST /api/admin/operator/model-providers/:provider/refresh`
accepts only the deployment `version`, uses the owned provider's stored endpoint,
type, billing group and encrypted credential, and atomically updates its model
IDs, metadata and discovery timestamp. It clears recovered pricing warnings,
records `model_provider.refreshed`, and returns only the safe catalog view.
Operator ownership, CSRF and pre-discovery/transaction version checks apply.
Failed discovery or concurrent edits leave the saved provider unchanged; no
workspace/service model selection is changed, including removed upstream models.

UI acceptance criteria derive from **Model providers are reused across services**,
**Model configuration uses a summary card and one editor**, **Common action buttons
use Reicon**, **Refresh icons rotate during loading**, **Routine action confirmations
and request errors use toasts**, **Content layout owns card spacing**, and the
provider-specific exception to **Do not add routine refresh buttons**. Saved rows
remain summaries, New/Edit remain modal, refresh uses a named 44px shared icon,
pending actions cannot duplicate or edit the record, and success/error feedback
does not replace the summary. Error retry preserves data; a version conflict
offers an explicit reload. Check the complete card for overflow and spacing at
1280px and 390px in both themes, including empty, pending, error and saved states.

`bash scripts/verify-model-provider-refresh.sh` prepares the pinned Bun dependencies,
portable plugin fixtures, Python and a temporary loopback-only PostgreSQL cluster
when no `TEST_DATABASE_URL` is supplied. Its Linux x64/Debian fallback installs
`@embedded-postgres/linux-x64@18.1.0-beta.16` and browser system libraries under
`/env`, not as runtime dependencies or system-wide packages. Temporary executable
fixtures use `/env` because the runner's `/tmp` is small and mounted `noexec`.
It runs the four mandatory checks, the offline runtime contract and selected
Playwright journeys against both the pinned source and the changed checkout.

Browser comparison source: `2782d4d2239d08e625bd60ccbd9b2ca4b5f627f5`;
candidate: the local patch on that source, with no dependency or shared-component
changes. Selected files are `model-providers.e2e.ts` (saved rows, editors, metadata,
model consumers and new refresh recovery), `loading.e2e.ts` (shared model setup
loading/error states), `transcription.e2e.ts` (the sibling provider panel's shared
busy/version lifecycle), and `setup-navigation.e2e.ts` (setup readiness/navigation).
No historical browser results are reused. The original-source comparison completed
locally before the final candidate run, with unchanged dependencies and browser
configuration. The selected startup fixtures were then repaired to match the
existing parallel bootstrap and setup-boundary recheck behavior introduced in
`5c57bb3`; runtime startup code is unchanged. Other browser flows, live provider calls,
Telegram, Docker images and deployment are outside this bounded local check.

Local results on Bun 1.3.14, Node 24.21.0, temporary PostgreSQL 18.1 and Chromium
headless shell:

- `bun run check` passed with nine existing deployment-diagnostic warnings;
  `bun run typecheck`, `bun run build` and `bun run test:runtime` passed. The
  contract checked 16 configured startup cases with zero external startup calls.
- `bun test --timeout 60000`: **1,986 passed, 9 skipped, 0 failures** across
  212 files. The skips are the opt-in Docker/exact-runner-image tests. All four
  new API regressions passed, covering ownership/CSRF, credential reuse and safe
  failures, metadata/pricing warning recovery, preserved selections, duplicates
  and a settings change during upstream discovery.
- Original-source selected Playwright run: **59 passed, 7 failed** out of 66.
  Before fixture repair the candidate reproduced the same seven failures.
  Final candidate selected run: **70 passed, 0 failed** out of 70. All four
  new refresh journeys passed at 1280px/390px in
  light/dark themes. They cover pending exclusion, retained data after failure,
  retry, decorated version-conflict errors/reload, persisted models/metadata,
  unchanged selections and updated model-picker options.
- The seven original-source failures came from stale fixture assumptions:
  startup-wait and session-restore fixtures assumed serial requests, workspace
  failure did not fail the automatic retry, and setup navigation reselected the
  current workspace rather than leaving setup. Fixtures now release held
  requests by endpoint, fail both workspace attempts before checking recovery,
  and enter/cancel New workspace to verify setup-status rechecks. Neutral startup,
  hidden authentication layout, error/retry and setup-entry assertions remain;
  no tests were skipped. This is a selected run, not a full browser-suite pass.
- Desktop/mobile screenshots were inspected for saved, empty, pending and error
  states across both themes, including card-edge spacing and visible controls.
  New/Edit remain modal and the saved provider display contains no form inputs.

The verification script's `core` phase repeats all mandatory non-browser checks.
`browser-current` repeats the selected candidate browser tests with environment
preparation; both phases now exit successfully. The final dependency install,
shell syntax, diff whitespace and Biome command also passed. The
default/all or `browser` phase also recreates and tests the pinned comparison
source. Work remains a local patch; no push, PR, release or deployment occurred.

Historical verification logs are archived by month to keep this active status ledger concise:

- [October 2026 archive](archive/implementation-status-2026-10.md) (125 entries)
- [September 2026 baseline archive](archive/implementation-status-2026-09.md) (32 entries)

## GitHub automation and sidebar updates deployed (2026-12-07)

The Kiri stack at `dev.stonegate.me` verified bundle `1796632657392-17352734`
at 08:40:59 UTC, replacing `1796628406267-52761905`. The deployed `origin/main`
source was `8b9ba8335736cd6fcd1eddef11dc5a8124d1931c`, tree
`76d7f02c7604559fd295ab1ad36d477b4d3f6446`. The application image was
`sha256:20c0139eaac3ea3fd5f8b60ae8f82f1d76a22df06197bfb0a20f52d0316b6bc5`.
The protected bundle records the four image pins and the source and asset
manifests. No stable release or version bump was made.

The comparison against deployed `e65aa47` covered the sidebar and account
changes and the GitHub automation links moved out of Plugins. On the clean
candidate with Bun 1.3.14 and Node 24.21.0, lint, types, build, the offline
runtime contract and Compose config passed. Bun reported 1,982 passes and nine
optional skips. The selected sidebar, account, mobile sign-out, setup, Site
domain, catalog, Settings, GitHub App, notification, review, repository and
package browser cases reported 91 passes. The two setup-status retry failures
reproduced on the exact deployed baseline at 1280px and 390px. No earlier
passes were counted and the remaining browser suite was not run.

The exact images passed offline app and Code Truth probes, runner checks,
disposable Compose readiness, a migration rerun and backup/restore. Cutover
verified the protected pre-release PostgreSQL backup and preserved configuration,
mounts and the PostgreSQL container. All five live services were healthy, the
host updater resumed, and both writers matched all 69 tested web assets.
Public health, repeated readiness and the hashes of admin HTML, JS, CSS and
all 61 chunks matched the verified build. The separate GitHub Verify run was
pending at cutover. [Verify run 47782096040](https://github.com/stonega/telo/actions/runs/47782096040)

## Full-width sidebar account divider (2026-12-07)

The divider above the account row reaches both sidebar edges on desktop and in
the mobile navigation sheet. The button and popup still align with the inset
navigation links. The divider inside the popup is unchanged.

Compared the local candidate on `fe70dce` with `701f92b`, which records the
verified `e65aa47` deployment. The four divider assertions failed before the
CSS change and passed after it at 1280px and 390px in both themes. All 34
selected cases in the sidebar, account and mobile sign-out suites passed.
Inspected the closed and open account row at both widths and in both themes,
as well as the short mobile sheet and pending and failed sign-out states.
No earlier browser results were counted. The rest of the browser suite was
not run, and this change was not deployed.

Lint, type checking, build and the offline runtime contract passed. The full
Bun run with disposable PostgreSQL recorded 1,982 passes, nine optional skips
and five connection teardown errors. All 92 tests across the four affected
integration files passed on rerun.

## Built-in GitHub features outside the Plugins catalog (2026-12-07)

Plugins no longer lists GitHub notifications or Review Bot. Deployment operators
can open both from **Settings → GitHub → GitHub automation**. Existing direct
links, enablement defaults and permissions are unchanged.

The local candidate was compared with `701f92b`, which records deployment of
`e65aa47`. The working tree also contained separate sidebar work. The catalog
assertions failed before the change and passed afterward at 1280px and 390px.
The 47 selected browser cases covered the catalog and package registration,
Settings navigation and operator access, GitHub App and repository flows,
notification settings, Review Bot, and the shared Codex and repository details.
Catalog loading, error and saved layouts were inspected in both themes, and
the new Settings links were inspected at both widths. No previous passes were
counted. The remaining browser suite and live deployment were not run.

Lint, type checking, build and the offline runtime contract passed. The full
Bun run with disposable PostgreSQL recorded 1,980 passes, nine optional skips,
two Review Bot timeouts and three connection teardown errors. All 68 focused
GitHub member, notification and Review Bot integration cases passed on rerun.

## Account popup action layout (2026-12-07)

The account popup puts Sign out on the left and the icon-only theme toggle on
the right of a single justified row. The toggle keeps an accessible action name
and is disabled while sign-out is pending. Guided setup retains its own footer.

The comparison used `701f92b` plus the verified account heading removal and
workspace selector changes below. The no-label assertions failed at 1280px
and 390px before the action change and passed afterward. Forty browser cases
passed across account, mobile sign-out, sidebar, setup navigation and Site
domain. Screenshots were inspected at both widths in both themes and for
pending and failed mobile sign-out. The two known setup-progress retry cases
and the remaining browser suites were not run. No earlier passes were counted
and no deployment was made.

Lint, types, build and the offline runtime contract passed. The full Bun run
with disposable PostgreSQL had 1,981 passes, nine optional skips, one release
fixture timeout and one database teardown error. The release fixture and all
eight GitHub issue integration cases passed on isolated reruns.

## Workspace selector alignment (2026-12-07)

The sidebar workspace trigger and its menu share the navigation rows' left
and right edges. The trigger text aligns with the sidebar icons. This does
not change form dropdowns, workspace switching, or permissions.

Compared the working tree with `701f92b`, which records the verified
`e65aa47` deployment. The four new alignment checks failed before the CSS
change and passed afterward. The sidebar, setup navigation, self-check, Site
domain and workspace deletion suites passed 43 selected cases, covering the
sidebar and workspace switching, setup and deletion. Open and closed states
were inspected at 1280px and 390px in light and dark mode. The two known setup
progress retry failures noted below were excluded. No previous passes were
counted. The full browser suite and deployment were not run.

Lint, type checking, build and the offline runtime contract passed. Bun tests
with disposable PostgreSQL passed 1,982 cases with nine optional skips.

## Account popup without a section heading (2026-12-07)

The account popup lists Model settings, Site domain and, when applicable, Setup
directly below the account identity. The visible Global heading is gone. The
accessible navigation name and operator permissions are unchanged.

Compared the working tree with `701f92b`, which records the verified `e65aa47`
deployment and differs from it only in documentation. The two updated heading
assertions failed against the unchanged UI and passed at 1280px and 390px after
the change. Account, mobile sign-out, sidebar, setup navigation, Site domain,
self-check and the admin setup-to-model journey yielded 42 distinct passes
across the focused runs. The same two setup progress retry failures reproduced
on clean `701f92b`. Screenshots were inspected at 1280px and 390px in both
themes, including mobile pending and failed sign-out states. No earlier passes
were counted. The rest of the browser suite was not run. The change was not
deployed.

Lint, type checking, build and the offline runtime contract passed for the
account popup change. The full Bun run with disposable PostgreSQL recorded
1,982 passes, nine optional skips and one database teardown error between
tests. The affected system integration file passed all 60 cases on its own.

## Sidebar icons and account popup (2026-12-07)

Sidebar links use distinct outline icons beside their labels. The compact
account row opens a popup upward with the account identity, operator-only
**GLOBAL** destinations and theme/sign-out controls. Operations, Runtime logs
and Settings stay in the main sidebar. The routes and permissions are unchanged.

Coverage compared the working tree with `901539e` and the Settings/sidebar
verification below. The sidebar, account, mobile sign-out, setup navigation,
Site domain and self-check suites passed 41 cases. A final focus-only code
adjustment reran nine of those and also passed the admin setup-to-model journey.
Screenshots were inspected at 1280px and 390px in light and dark mode. The run
covered keyboard dismissal, outside clicks, long names, theme persistence,
pending and failed sign-out, and Global visibility for operators and members.
Two existing setup progress retry cases also failed in the initial run, as
on the earlier clean baseline. No unrelated browser suites were rerun.

Lint, type checking, build and the offline runtime contract passed. Bun tests
with disposable PostgreSQL passed 1,948 cases with nine optional skips. That
initial validation was local and did not include a full browser run.

The direct VPS rollout verified bundle `1796628406267-52761905` at 07:33:44 UTC,
replacing `1796625239117-33316474` on the Kiri stack at `dev.stonegate.me`.
It deployed `e65aa471dd0342567b831acb9c608bba90d7750a` (tree
`e3e71243af77f310b9cb944fda6df1dec83ce201`) from `origin/main`. The application
image was `sha256:84abb0ed55d4d9d6bdc4b62d63b76f024360682f128a8b8c8a02c3bfb0e3bd8c`.

The release comparison against deployed `6668690` included the Overview and
Settings moves as well as the sidebar. With Bun 1.3.14 and Node 24.21.0, lint,
types, build and runtime checks passed. The PostgreSQL suite had 1,947 initial
passes and nine optional skips. All ten native-runtime cases passed in isolation,
recovering the one initial timeout. Across the browser runs, 164 distinct cases
passed. A separate database gave all 17 admin cases a clean pass after the wider
run picked up another suite's workspace fixture. The eight remaining sign-in,
session expiry and setup progress failures also reproduced on clean `6668690`.

The four exact images passed offline startup and Code Truth probes, disposable
Compose readiness, a migration rerun and backup/restore. The cutover verified
the protected pre-release database backup and preserved configuration, mounts
and the PostgreSQL container. All five services were healthy, both writers
matched the 69 browser-tested assets and the host updater resumed. Public
health and repeated readiness passed. The served admin HTML, JS, CSS and
all 61 chunks matched the tested build. [Verify run 47771659953](https://github.com/stonega/telo/actions/runs/47771659953)
was pending at handoff. No stable release or version bump was made.

## Workspace Settings categories (2026-12-07)

Settings has workspace-scoped Workspace, Bot and GitHub destinations. Workspace
retains team configuration, budgets, pause and deletion. Bot contains the
Telegram connection editor, the saved Telegram behavior summary and switch
editor moved from Operations, and the Bot chat model. GitHub contains App and
repository management. Overview keeps the connection summaries and links to the
matching categories. GitHub returns to the originating workspace's GitHub category
and resumes repository selection after OAuth. Setup and popup callbacks retain
their own flow. Legacy Plugins callback URLs redirect to GitHub settings.
Self-check links to the new destinations for the owning deployment operator.
No integration permissions, dependencies or migrations changed.

Browser selection uses `a59b5db`, which records the verified `6668690` deployment,
as the verified baseline. The final settings change is based on `21f7f48`,
which includes the Overview loading change. The wider browser run used a
working-tree snapshot that also included separate sidebar navigation edits. Selected coverage
includes settings and editors, Overview and navigation, setup and GitHub returns,
Telegram and Operations, model/search/transcription selection, workspace
lifecycle and adjacent integration consumers. No baseline browser results were
counted. The initial wide run recorded 176 passes. Focused reruns covered the
changed GitHub and Telegram flows, corrected stale or isolated browser fixtures,
and verified Overview, sidebar and Site domain. Across the selected runs,
199 distinct scenarios passed. The two remaining setup-visibility scenarios
also fail on clean `a59b5db`; neither is counted as a pass. Desktop and mobile
screenshots at 1280px and 390px were inspected, including the Bot behavior editor
in both themes. This is a local change, not a full browser-suite or live service
check.

Lint, strict types, the build and the offline Node runtime contract passed.
The first full Bun run recorded 1,982 passes and nine optional skips with
PostgreSQL teardown errors. The pinned Bun 1.3.14 snapshot run encountered a
Review Bot timeout and lacked nested test dependencies. The Review Bot case,
Code Truth and template tests, and all 29 focused GitHub and self-check
integration tests passed separately. No clean full Bun pass is claimed.

## Admin sidebar navigation (2026-12-07)

Operations and Runtime logs now sit directly above Settings. The section below
Settings is labeled **GLOBAL**. The workspace selector keeps its accessible
name and displays the selected workspace without a separate visible label.
Operator permissions, destinations and setup visibility are unchanged.

Browser coverage used an isolated working-tree snapshot based on `a59b5db`,
which records the verified `6668690` deployment. All 15 sidebar cases passed,
including screenshot inspection at 1280px and 390px, workspace switching,
empty and short-screen layouts, and permissions. Both new order-and-label
tests failed on the unchanged baseline. Ten adjacent account and setup
visibility cases also passed. Wider checks included Operations, logs, session
expiry and Site domain. The unchanged baseline reproduced the log timing,
session expiry, setup progress and Site domain failures. The snapshot's
separate Bot settings changes did not pass the four switch-editor journeys.
No earlier results were reused and no full browser run or deployment is claimed.

Lint, type checking, build and the offline runtime contract passed. The full
Bun run recorded 1,964 passes, nine skips and eight failures, including database
connection and timeout errors and a Code Truth contract mismatch. The native
runner case that failed in that run passed on an isolated rerun.

## Overview layout while the page loads (2026-12-07)

After startup establishes the session and workspace, Overview shows its heading,
description, count cards and permitted connection cards while its code downloads.
The data-loading state shares that layout. Unknown values use skeletons, and
connection management stays disabled until the data arrives. Startup before
session resolution still uses the neutral Telo screen.

Browser scope was selected from `a59b5db`, which records the verified
`6668690` deployment. Both slow-code regressions found the generic loader
without the fix. All 13 cases in `overview-loading.e2e.ts` passed on an isolated
local snapshot, including slow code, slow data, access, retry and adjacent
Settings cases. Both `overview-coding-counts.e2e.ts` cases passed against the
same build. Visual checks at 1280px and 390px covered both loading phases,
failure and populated retry, including mobile dark mode. The Settings test
fixture was corrected to return model catalogs after a failure reproduced on
the clean baseline. Wider checks exercised admin routing, workspace navigation,
authentication and connection controls. The clean baseline reproduced
startup, sign-in and session-expiry failures found in those wider checks.
No earlier browser results were reused, and no full browser or live deployment
verification is claimed.

## Telegram bot settings switches (2026-12-07)

Operations shows the five Telegram bot options as labeled switches in the Edit
dialog. Labels align left and switches align right, including when labels wrap.
The saved summary, explicit save, private-topic dependencies and Telegram API
contract are unchanged. The member editor shares the switch row.

Browser selection compared the working tree based on `5c57bb3` with the scoped
verification recorded in `218553b`, accounting for the intervening admin
bootstrap, bundle and member changes. The Operations and Telegram bot suites
exercise the editor and adjacent bot management. Groups and Members, GitHub
members, the plugin catalog and the general admin suite cover the shared switch
and changed admin entry paths. All 74 selected tests passed. No earlier browser
result was counted. The new regression found zero switches on the unmodified
editor. Local Chromium checks
covered 1280px and 390px in both themes, including draft cancel, pending locks,
save failure and retry. A separate mobile run checked forced colors with reduced
motion. Other browser suites and live Telegram were not reverified.

Biome, type checks, the build and the offline Node runtime contract passed. Bun
on disposable PostgreSQL 17 reported 1,980 passes, nine optional sandbox-image
skips and two failures. The legacy preset skill count and team currency default
failures reproduced on clean `5c57bb3` and were left unchanged in the initial
UI commit.

The release follow-up restored those defaults in lightweight read-only admin
responses without loading history or persisting defaults during GET requests.
It also corrected the team currency browser fixture to return the model
catalogs used by Workspace settings. On Bun 1.3.14 and Node 24, lint, types,
build and the runtime contract passed. Bun reported 1,982 passes and nine
optional sandbox-image skips. The 83 passing browser cases were retained after
the fixture-only correction, and all four currency cases passed on rerun.

At 06:38:49 UTC, bundle `1796625239117-33316474` deployed commit
`6668690089f6c36487e0f80e4b7d1892fffa9574` (tree
`6cd96b4486f6fb85829c0f2e1ceff514e7c7d967`) from `origin/main` to the active
Kiri stack at `dev.stonegate.me`. The app image was
`sha256:31528f249ef0cb2bee4c976a822e441587a834183db0924e36343cf1b9f14229`.
Exact images passed the offline runtime and Code Truth probes, disposable
Compose readiness, migration rerun and backup/restore checks. The guarded
cutover verified the protected production backup and preserved configuration,
mounts and the PostgreSQL container. All five services were healthy, both
writers matched the tested admin assets, and the public health, readiness,
admin entry and Operations chunk were verified. Verify run `47764725105` was
pending at handoff. No stable release or version bump was made.

## Gemini 3.5 Transcribe as an optional provider (2026-12-06)

Gemini can be configured in the deployment transcription catalog and selected
per workspace without changing its chat model or existing transcription choices.
The adapter sends inline audio via the Gemini Interactions API in verbatim,
non-streaming mode with `store: false`. It uses automatic language detection,
extracts only completed model output text, and uses the existing pin, retention,
cache and error-handling path. No dependency or migration was added. See
[Gemini and the other transcription providers](transcription.md).

Deterministic integration tests covered provider save, workspace isolation and
delivery for a synthetic Mandarin Telegram voice note. All five transcription
browser scenarios passed, including Gemini catalog and workspace selection at
desktop and mobile sizes. The browser scope was selected against the verified
`20cb9ad` deployment, focusing on the changed provider catalog and workspace
selector. This was not a full browser suite. Lint, typecheck, build and the
Node runtime contract passed, and 1,968 Bun tests passed on isolated PostgreSQL
with nine optional sandbox-image cases skipped.

Verified on `dev.stonegate.me` at 14:47:14 UTC in bundle
`1796567991379-2062854328`, replacing `1796553191470-847345165`. The source was
`a877a251dfa9bb7f97a6b67abac8c668b5fc25a2` on `origin/main` (tree
`230f44337917155878d3b17986fdaa0ffca3369f`). The application image was
`sha256:800c68606278e61a1f7a33ab1f786117c8adc974c694da6e319c5489078c53fc`.
The exact images passed the offline runtime and Code Truth checks, disposable
Compose readiness, migration rerun and backup/restore. The protected production
backup, preserved config and mounts, five healthy services, matching browser
and deployed assets, and repeated public readiness were verified. The affected
workspace retained its Deepgram selection. No stable release or version bump
was made. GitHub Verify run `47662181482` was pending at post-cutover
verification. No live Telegram message was sent. Google rejected the test
environment's API key, so live Gemini transcription of the original recording
remains unverified.

## Nova-3 voice language hints and uncertain transcripts (2026-12-06)

Private Telegram audio can carry supported language hints to multilingual
Nova-3. The hint uses the member's Telegram language and, when supported by
recent retained messages, a Mandarin signal. No message text is sent as a hint.
Cached transcriptions include the hint set in their identity. Very low
confidence Deepgram transcripts fail with `audio_low_confidence` before normal
chat processing. The reply invites the member to resend or type their request.
History and memory behavior remain unchanged. See the
[incident analysis](../../postmortem/2026-12-06-misheard-telegram-voice.md).

Local integration tests cover English and Mandarin hints, the nonempty
low-confidence response, scoped bare text retry and normal authorized history
from a successfully transcribed voice note. The full suite passed 1,959 tests
with nine optional sandbox cases skipped. Lint, type checks, build and the Node
runtime contract passed. Deepgram acknowledged the language hints on synthetic
speech, but the four-second synthetic sample remained unrecognized. An
operator-authorized test later retrieved the original recording. Auto and
hinted multilingual requests both still recognized it as Persian at 0.7725
confidence. Fixed Mandarin (`language=zh`) recognized the weather question at
0.9854. The hinted change is not deployed and is insufficient for the reported
recording. No live configuration or conversation state was changed by the test.

## Private Telegram retry guidance stays in scope (2026-12-06)

A bare retry in private chat is handled before queuing a model run, after
dedicated task controls including Browser resume. A retained reply or the latest
request in the same native Topic can identify a transcription failure. The bot
sends resend guidance or asks the member what to retry. The lookup remains bound
to the current workspace, bot, actor, chat and Topic and cannot replay media or
use cross-Topic memory. See the [incident analysis](../../postmortem/2026-12-06-unanchored-telegram-retry.md).

Local verification with isolated PostgreSQL covered the failed voice-to-retry
flow through ingress, execution and the Telegram delivery worker, with unrelated
retained memory and a duplicate update. The focused transcription, retry-scope
and Browser continuation run passed all 37 tests. The full suite passed 1,957
tests across 210 files with nine optional sandbox cases skipped. Lint, strict
types, the production build and the Node runtime contract passed. Browser
selection against the verified deployed baseline `46d6d9f` covered 24 Threads,
Run Details and Transcription scenarios. The candidate's tested admin assets
matched the image byte for byte. This was not a full browser suite.

Verified on `dev.stonegate.me` at 10:40:15 UTC in bundle
`1796553191470-847345165`, replacing `1796550532251-1617437313`. The source was
`20cb9ad6ae4be01f535e54e1b1a4f94f85901033` on `origin/main` (tree
`6e8362f28dd9f0bea00eed7acef01218d9db38cb`), and the app image was
`sha256:63c9bd9a1736fe8487ae4df5c7c782ad2ea1699bd8fc1381005015494aabedca`.
The exact images passed the offline runtime and Code Truth tests, disposable
Compose readiness, migration rerun and backup/restore. The protected production
backup was verified, and configuration, mounts and the PostgreSQL container
were preserved. All five services were healthy, both writers matched the tested
distribution, and independent public readiness returned HTTP 200. GitHub Verify
run `47638953901` was pending at post-cutover verification. No stable release or
version bump was made, and no live Telegram message was sent.

## Workspace model settings and multilingual voice deployed (2026-12-06)

The direct VPS cutover was verified at 09:56:34 UTC in bundle
`1796550532251-1617437313`. It deployed the freshly fetched `origin/main`
commit `46d6d9f497463b46b03030a7bb90c026743a4cb7` (tree
`eb9d28d47cdf97e9d79dad0b26ae199213410129`) over `0a2acc7`. The application
image is `sha256:9aa9b2be4c2c153c98060d0ccc8725aaf7ffa1801b7979846fadf8af6df38c34`.
No stable release or version bump was made. GitHub Verify was still pending
at post-cutover verification.

With Bun 1.3.14 and Node 24.21.0, lint, strict types, production build and the
Node startup contract passed, along with 1,952 Bun cases on the pinned
PostgreSQL image (nine optional sandbox-image cases skipped). The browser
selection against `0a2acc7` reused the 66 earlier results for unchanged
behavior and reran 16 affected setup, settings, authorization, search,
transcription and self-check journeys. The browser-tested HTML, JavaScript
and CSS matched the image byte for byte. This was not the full browser suite.

The exact images passed the offline app and Code Truth checks, disposable
Compose readiness, migration rerun, and backup/restore. The protected
production backup was verified. Runtime configuration, credentials,
production mounts and the PostgreSQL container were preserved. All five
services were healthy, all 30 application distribution files matched in
both writers, and the public admin bundle and repeated readiness checks
passed. The workspace retained its selected Deepgram provider. No historical
run was replayed, and a fresh native Telegram voice note remains the live
end-to-end check.

## Deepgram Nova-3 uses multilingual voice transcription (2026-12-06)

The Deepgram adapter now sends `language=multi` for `nova-3` and
`nova-3-general`. Other model overrides keep their existing language-detection
behavior. No settings, database schema, or audio processing changes are needed.
The Telegram ingress-to-delivery regression fails against the old request
options and passes with the new options, including successive English and
Mandarin voice notes in a single Topic. See the
[incident investigation](../../postmortem/2026-12-06-deepgram-voice-language-detection.md)
for the live synthetic comparison and its limits.

This is a backend request change against the locally verified settings move
below. Lint, strict TypeScript, the production build and the offline Node
runtime contract passed. The disposable PostgreSQL Bun run passed 1,952 tests
with nine optional sandbox-image skips. The backend correction alone did not
require a browser rerun. See the combined rollout above for release checks.

## Bot chat model moves to Workspace settings (2026-12-06)

The workspace operator now finds the saved Bot chat model and its Edit dialog
in **Workspace settings**. Model settings keeps the shared model, search and
transcription provider catalogs. Setup keeps its guided model form. The move
does not change saved selections, credentials, authorization, or the model API.
Telegram's disabled-transcription message and the self-check finding point to
the new location.

The local candidate is the working tree on `96d950e`. The verified deployment
baseline is `0a2acc7`; the intervening commit changes only this ledger. Lint,
strict TypeScript, the production build and the offline Node runtime contract
pass. The Bun run with disposable PostgreSQL passed 1,950 cases with nine
optional sandbox-image cases skipped.

Browser scope covered administration and setup, model providers and workspace
selection, transcription, web search, and the self-check link. The admin,
model-provider, transcription and self-check files passed 58 cases. Web
search passed eight more after correcting its sign-in fixture to expect the
canonical Model settings URL. At 1280 px and 390 px, the checks covered the
separate saved summary and editor, loading/empty/error states, pending saves,
retry, workspace isolation and operator access. Light and dark layouts were
inspected. Other browser suites and live provider calls were not exercised
in this browser run. See the combined rollout above for release checks.

## Coding worker idle polling and memory cleanup (2026-12-06)

The local follow-up separates coding task advancement, release effects and
conversation receipts from historical memory retention. The poll selects only
due work and leaves settled history out of workspace reads. Retention batches
source IDs and dependency snapshots; revoked results are hidden before runner
erasure. Erasure retries use durable task flags and a 30-second backoff, preserve
terminal state and keep the existing uncertain-publication fence. No migration
or CI configuration change is required.

In a local PostgreSQL 17 comparison against `1ed2544`, with 17 inactive coding
tasks and 96 retained runs, a single coding tick went from 51 full workspace
reads and 1,531 ms elapsed to zero reads and 10 ms. This is a local fixture result,
not a production CPU measurement.

Biome, strict TypeScript, production build and the offline Node runtime contract
passed. The isolated full Bun rerun passed 1,950 cases with nine optional
sandbox-image skips. The PostgreSQL teardown errors from the earlier concurrent
run did not recur. All 203 selected real PostgreSQL integration cases also passed.
Browser selection against the `1ed2544` base was limited to administrative task
responses and their affected consumers. The administration, Antigravity, coding runtime,
environment, Stop and workspace deletion suites passed 59 cases. Both Overview
task-list cases passed after correcting their legacy URL expectation and extending
them to verify memory redaction. No full browser result is claimed.

The operator-authorized VPS rollout completed at 06:25:29 UTC in bundle
`1796537854373-49245005`. It deployed main-reachable commit
`0a2acc7d765d5ccde58f457655ea2efd646c4499` (tree
`5da2022dfc18e9d9cf5b14e587022de0f3ffe138`) over `1d82d68` without publishing a
stable release or changing the version. The exact images passed offline startup
and Code Truth checks, disposable Compose readiness, migration rerun and
backup/restore. The production backup was verified, the PostgreSQL container
and production mounts were preserved, all five services were healthy, and the
public health, readiness and admin requests returned HTTP 200.

The 24-second pre-cutover and 72-second post-cutover samples had no active
coding runs, queued assistant runs or pending outbox work at their endpoints.
Worker CPU fell from 0.829 to 0.181 cores, PostgreSQL from 0.290 to 0.113 cores,
and observed PostgreSQL-to-worker traffic from 10.046 to 2.093 MB/s. The post
sample covered a complete maintenance cycle. CI runner load was observed
separately and was about 1.59 and 1.78 cores respectively, with runner counter
resets in both samples. These measurements are for the application services,
not CPU usage across the entire host. Image IDs, checks and resource samples
are retained in the protected release bundle.

## Idle worker database load (2026-12-06)

Production v0.1.54 showed a persistent idle cost separate from self-hosted CI.
After CI load subsided, the worker still averaged 1.10 cores and PostgreSQL
0.37 cores. A separate 12-second capture measured about 375 MB from PostgreSQL
to the worker with no pending run jobs or recent Telegram ingress. A CPU sample
showed JSON parsing and serialization, and the deployed recovery loop reloaded
the entire workspace for every dispatched run, including completed history.

Recovery now selects only queued or running outbox candidates by tenant and
run ID, skips live leases and rechecks state before rescheduling. Five-second
maintenance uses lightweight workspace data and candidate queries. No-op
notification and Review Bot ticks no longer hydrate retained run history.
The full retention sweep still runs at startup, about once a minute while idle,
and when work requires it. There is no schema, configuration, or CI change.

In a single local PostgreSQL 17 comparison with 96 completed runs against
`2cd84eb`, one idle recovery pass went from 96 full workspace reads and
1,972 ms elapsed to zero full reads and 2 ms. This measures the recovery pass,
not the predicted production CPU reduction. The PostgreSQL regressions exercise
idle worker ticks, tenant isolation, live and expired leases, crash recovery,
scheduled and Mission wakeup candidates, and retry timing.

Biome, strict type checks, build and the offline Node runtime contract passed.
The final Bun run passed 1,949 tests, with nine optional image cases skipped.
The first run's transient PostgreSQL teardown error did not recur.

Browser selection used the documented `e5cbe6b` comparison baseline and the
`2cd84eb` working-tree base, including the intervening setup/navigation changes.
All 59 selected cases passed across administration, Telegram bot settings,
workspace deletion, run details, GitHub notifications, team workflows and
Missions. No previous results were reused. The browser fixtures do not run the
worker, so production scheduling and delivery coverage comes from the real
PostgreSQL integration tests. No full browser-suite pass is claimed.

The operator-authorized VPS rollout completed at 04:02:38 UTC in bundle
`1796529214699-93881093`. It deployed main-reachable commit
`1d82d6840fa8bf8753e862d1e19e2ae89f584553` (tree
`eef626dc352ba173074838efbb36db9418d8f95a`) over `2cd84eb` without publishing a
stable release or changing the package version. The exact VPS images passed
the Node 24 startup contract, real offline Code Truth index/MCP, disposable
Compose readiness, migration rerun and backup/restore. The protected production
backup passed archive verification. All five services and the public health,
readiness and admin routes passed the post-cutover checks. PostgreSQL identity
and production mounts were unchanged.

With no queued or running runs, measured PostgreSQL-to-worker traffic decreased
from about 26.1 MB/s in the 12-second pre-cutover window to 11.9 MB/s across the
72-second post-cutover window, including a normal retention interval. Worker
CPU decreased from 0.89 to 0.78 cores, and production PostgreSQL from 0.45 to
0.31 cores. CI did not contribute a valid delta in the longer window because
its runner counters reset. The worker and database counters remained valid.
A separate 24-second cross-check observed 0.86 worker cores and 1.44 CI runner
cores, so the production CPU samples are not a controlled idle-CI comparison.
The coding executor still polls terminal tasks with retained memory and loads
full workspaces for its locked checks. Production had ten failed or cancelled
tasks with retained memory and seven tasks in review, with no coding execution
running. That residual path was not changed in this release.
The image IDs, checks and resource samples are retained in the release bundle.

## Telegram webhook registration in bot settings (2026-12-06)

Saving a verified Telegram token in webhook mode now registers that bot's
workspace URL, or the original URL for the shared legacy bot. The token remains
saved if registration fails. Setup and **Overview → Manage bot** show the
failure and let the operator retry registration without re-entering the token.
The bot stays subject to the existing activation and membership requirements.
Polling makes no registration calls. Webhook status and copyable Telegram URLs
are in **Manage bot**, while changing a site domain still requires deliberate
re-registration after DNS and HTTPS are ready.

Browser selection compared the working tree with clean `e5cbe6b`. The selected
checks cover bot setup and rotation in both transports, workspace isolation,
the saved Overview and editor, error recovery, Site domain's remaining service
controls, and the adjacent GitHub setup and navigation. The new settings and
site browser checks passed, and the loading, pending, failure and registered
views were reviewed at 390px and 1280px. Two setup-navigation cases also failed
on the clean baseline and remain unverified. An unrelated plugin test stopped
the rest of the clean serial admin run, so the two affected admin journeys
were selected explicitly on the candidate. In all, 35 selected browser cases
passed and the two baseline navigation failures reproduced. No baseline passes
were reused and no full browser-suite pass is claimed.

Biome, strict TypeScript, build and the offline runtime contract passed. The
full Bun test run on disposable PostgreSQL passed 1,912 tests with nine optional
sandbox-image skips and no failures. No live Telegram registration or production
deployment was performed.

## Dedicated GitHub Apps for new workspaces (2026-12-05)

Each additional workspace created through setup gets a dedicated GitHub App slot
in `workspace_github_apps` (`migrations/032_workspace_github_apps.sql`) instead
of reusing the operator's shared `github_apps` configuration. Existing
workspaces continue to use the operator-level GitHub App and
`/github/webhook/:operatorId` endpoint without migration disruption. New
workspaces register their own GitHub App via manifest conversion, use a
workspace-scoped webhook URL (`/github/webhook/workspace/:workspaceId`) and
isolated webhook secret/recovery state (`workspace_github_webhook_recovery`),
and resolve their dedicated app across OAuth, repository sync, Review Bot,
notifications, Codex, Antigravity, skills, plugins, releases, and Telegram
member links.

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:
`bun run check` (only the nine pre-existing incident-script warnings),
`bun run typecheck`, `bun run build`, and `bun run test:runtime` (zero external
startup calls) passed. Selected PostgreSQL integration suites (147 tests across
10 files, including the new dedicated GitHub App registration, OAuth,
installation isolation, and webhook isolation test) and selected Playwright
browser suites (38 tests across `admin`, `setup-navigation`,
`github-repository-sync`, and `github-notifications`, against baseline `7d34d61`,
no reused results) passed. This is bounded browser coverage; live GitHub App
creation and production cutover remain outside local verification.

## Public GitHub repositories in Codex (2026-12-05)

An explicit private-chat request can start a read-only Codex investigation of a
public GitHub repository without a linked account or workspace installation.
Existing coding tasks can attach explicitly named external public references
without extending the target or installation-token scope. GitHub metadata must
confirm public visibility, and import uses anonymous Git at a pinned SHA.
Standalone analysis reads only committed objects, cannot publish or become a
development task, and rechecks current public visibility before delivering a
result. Installed-reference and target permissions are unchanged.

Browser selection used the documented all-suite verification for the dedicated
Telegram bots change (comparison base `9998c73`) and HEAD `7d34d61` for this
task's source scope. All 52 selected cases passed on the working tree with no
reused results. Coding runtime, task stop and overview counts cover the affected
task surface, and GitHub plugin permissions and repository sync cover the shared
connection boundaries. This is bounded coverage, not a full browser run.

Biome, TypeScript, the production build and the offline Node integration
contract passed. All 205 focused tests passed. The final full Bun run on
disposable PostgreSQL passed 1,936 tests with nine optional image tests skipped.
The initial full run saw a Browser continuation assertion and a PostgreSQL
teardown error that did not recur on the final run.

The real anonymous smoke pinned and read a committed file from
`octocat/Hello-World`. The bundled Code Truth catalog regenerated without a
content change and its service smoke passed. No real Codex model or Telegram
interaction, production image cutover, or external write was performed.

## Dedicated Telegram bots for new workspaces (2026-12-04)

Each additional workspace has a separate bot registration, token, receiver and
activation state. Setup verifies the identity with Telegram and enforces exclusive
assignment. Existing workspaces continue to use the original bot. The worker,
webhook receiver, outbound deliveries and Mini Apps resolve the bot by workspace.
The polling and webhook integration fixtures exercise two bots with the same
Telegram actor and update ID.

The local candidate was verified against baseline `9998c73`. Changes to ingress,
delivery and administration warranted a full browser run. All 499 scenarios
passed. After extending the token-rotation assertions, all 17 admin scenarios
also passed in both webhook and polling modes. The duplicate-bot error and
saved identity were inspected at 390px and 1280px. With Bun 1.3.14 and disposable
PostgreSQL, 1,923 tests passed and nine optional sandbox-image tests were skipped.
Static checks, the production build, Compose validation and the Docker runtime
contract passed. The built image migrated a fresh database and served healthy
app, worker readiness and setup endpoints. Telegram interactions used fixtures.

## Earlier shared-bot setup (superseded, 2026-12-04)

The setup wizard shows the shared bot's username when a deployment already has
a verified identity and a saved token. Continuing opens GitHub setup for the
selected workspace. The browser regression creates a second workspace, reloads
its Telegram step and verifies that continuing sends zero credential writes.
Overview still supports rotating a token for the same bot and explains an
identity mismatch returned by the credential API.

At baseline `ca39b13` the 17 admin browser scenarios passed, and a new
different-bot check reproduced the raw error code. On the local working tree
all 60 selected admin, model-provider and setup-navigation scenarios passed.
The selection covers initial setup, the adjacent model and GitHub steps, navigation
and token management. The shared-bot summary was inspected at 390px and 1280px.
No previous browser results were counted toward the candidate. Checks, strict
types and the build passed. With disposable PostgreSQL the full Bun run had
1,917 passes, nine skips and one unrelated private-forwarding failure that also
reproduced on clean `ca39b13`. Live Telegram and production remain unverified.

## Antigravity Google sign-in with default settings (2026-11-23)

The admin endpoint now rechecks the same effective sign-in method after the runner
starts OAuth. Workspaces without saved Antigravity settings keep the default
Google OAuth session, and a workspace that switches to a Gemini API key still
rejects Google sign-in. The modal explains a saved-mode conflict and keeps the
draft available for retry.

The PostgreSQL integration test reproduced HTTP 409 on `ad91478` and now covers
starting and completing OAuth before saving settings. The browser selection ran
20 Antigravity, coding runtime and plugin catalog scenarios against the locally
and VPS-verified `ad91478` baseline. Desktop and mobile checks cover the saved
summary, editor, sign-in progress, mode-conflict message and retry. No shared
routes, fixtures or dependencies changed. Live Google account authorization
remains outside this verification.

## Antigravity CLI Google sign-in startup (2026-11-23)

The container runner images now include checksum-pinned `agy` 1.5.15 for Google
sign-in and coding tasks. Native runners resolve the executable before setting
the isolated login or task home, so a service-user installation under `.local/bin`
works with the shipped systemd `PATH`. The auth regression checks recovery after
the executable becomes available, and the container smoke checks the bundled CLI
in the task image and Google sign-in startup through the supervisor endpoint.

The full Bun suite passed 1,858 tests with 9 Docker-gated skips. The exact app
image passed the integration startup contract with zero external startup calls.
The rebuilt Linux x64 supervisor returned a Google sign-in link with networking
disabled, and both task images ran `agy` as the task user. The builds used a
local mirror of the checksum-verified Google archive after direct downloads
stalled. Both pinned archive checksums were verified. The native runner also
returned a Google sign-in link with the systemd service's `PATH`. The Docker
and native Compose overlays passed configuration validation.

The unmodified `8535864` supervisor reproduced the sign-in startup error. The
broader runner smoke passed its Antigravity checks and then failed at parallel
Codex task setup. The same Codex failure reproduced on the unmodified baseline.

Browser selection compared the Telo rename's verified baseline (`9df3aaa`) with
`8535864` plus this working-tree fix. All 55 selected tests passed. Antigravity
covered the sign-in link, code completion and alternate sign-in method. The coding
runtime, coding environments, coding stop, plugin catalog and GitHub repository
sync suites covered shared controls and dependent screens. The sidebar and update
suites covered navigation, themes and update entry points changed since the
baseline. No earlier passing tests were carried forward as evidence for this fix.
Live Google account authorization and workflows outside this browser selection
remain unverified.

## Explicit reference repositories and multi-turn context resolution for coding tasks (2026-11-22)

Fixed reference-repository attachment for multi-turn coding requests and repository-name typos with zero new runtime dependencies or database migrations:

1. **Explicit `referenceRepositoryIds` & contributor context scanning (`src/coding/reference-sources.ts`, `src/coding/tasks.ts`, `src/coding/executor.ts`, `src/coding/extension.ts`, `src/coding/development.ts`, `src/browser/privacy.ts`)**:
   - Added optional `referenceRepositoryIds` (up to 4 connected readable repositories) to `start_development_task` and `send_development_input`, persisted on `DevelopmentTask.requestedReferenceRepositoryIds`, carried across `correctDevelopmentRepository`, and cleared on privacy redaction/pruning.
   - Updated `DevelopmentExecutor.prepareReferences` and `requestedReferences` to also scan contributor-authored messages saved in the task's `context` event (excluding `assistant` and non-contributor messages) so short confirmation turns (such as `"开始！"`) resolve reference repositories named earlier in the conversation.
   - Preserved read-only permission boundaries: every reference repository is validated against workspace selection, archived/disabled flags, group-bound public-only rules, and live `authorizeVerifiedRepository` read access for all contributors.
2. **Clearer user-facing messaging & prompt wording (`src/coding/failure-messages.ts`, `src/coding/development.ts`, `src/coding/extension.ts`)**:
   - Updated `coding_reference_source_unavailable` to distinguish unattached vs. unreadable reference repositories without exposing internal "snapshot" jargon, instructed Codex to use plain repository names in user-facing summaries/questions, and clarified that complaints or status discussions about failed tasks do not authorize starting a new coding task.

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`, `bun run build`, `bun run test:runtime` (16 ordinary + 16 configured startup cases, **zero external startup calls**), and `compose.yaml` validation pass.
- Full unit suite (`bun test tests/unit`): **1,010 passed, 9 Docker-gated skips, 0 failures** (6,055 assertions), including expanded `tests/unit/coding-reference-sources.test.ts`.
- Selected PostgreSQL integration suites (`development.test.ts`, `coding.test.ts`, `antigravity.test.ts`): **140 passed, 0 failures** (1,105 assertions), including multi-turn context, typo + explicit `referenceRepositoryIds`, follow-up additions, and denied-access rejection.
- Browser tests were not run because no `web/` source, dependencies, or UI behavior changed.

## GitHub repository creation for personal accounts and organizations (2026-11-22)

Added Telegram-approved GitHub repository creation (`propose_github_repository`) with zero new runtime dependencies or database migrations:

1. **GitHub App permission & REST API client (`src/github/registry.ts`, `src/github/app.ts`)**:
   - Added least-privilege `repository_creation: "write"` to `githubAppPermissions` for new App manifests (without granting broader `administration: "write"` deletion/transfer privileges); existing installations with either `repository_creation: "write"` or `administration: "write"` are accepted at invocation time.
   - Added `GitHubApp.installation`, `organizationMembership`, `organization`, and one-shot `createRepository` (`POST /user/repos` for personal accounts, `POST /orgs/{org}/repos` for organizations) with strict validation, no retries/redirects, and safe error classification.
2. **Personal-owner & organization-permission enforcement (`src/github/repositories.ts`, `src/domain.ts`, `src/autonomy/policy.ts`, `src/github/extension.ts`, `src/github/user-access.ts`, `src/workflows/service.ts`, `src/orchestration/wakeup.ts`, `src/agent/plugin-service.ts`, `src/agent/plugin-runtime.ts`, `src/jobs/queue.ts`, `src/worker.ts`)**:
   - Always requires a verified personal GitHub account connection (`/github` in private chat), interactive non-scheduled runs, private Telegram chat for `private`/`internal` visibility, and explicit requester approval within 15 minutes (immutable L3 gate).
   - **Personal account installations (`User`)**: verifies the requester's live GitHub identity matches the connected personal account owner, blocks other workspace members (including admins), rejects `internal` visibility, and calls `POST /user/repos` with the owner's rotated user access token.
   - **Organization installations (`Organization`)**: verifies active organization membership (when `members: read` is granted) and evaluates returned `members_can_create_*` org policy rules before proposing, then executes `POST /orgs/{org}/repos` using the requester's user access token so GitHub authoritatively enforces the organization's exact permission setup (org owners, member privileges, custom org roles and enterprise policies).
   - Loads `propose_github_repository` whenever `workspace.github.installationId` is connected (including 0-repository workspaces), commits an atomic reservation before `POST`, immediately adds the created repository to `w.github.repositories` (and nudges member permission sync) when `allRepositories: true`, and preserves explicit selection when selected-only.
3. **Skill & documentation (`skills/telo-github/SKILL.md`, `docs/implementation/github-app.md`, `docs/design/github-workflows.md`, `docs/user/github.md`)**:
   - Documented personal vs. organization repository creation rules, required App permissions and Telegram guidance.

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`, `bun run build`, and `bun run test:runtime` (16 ordinary + 16 configured startup cases including `propose_github_repository`, **zero external startup calls**) pass.
- Full unit suite (`bun test tests/unit`): **1,009 passed, 9 Docker-gated skips, 0 failures** across 132 files (6,049 assertions), including new `tests/unit/github-repositories.test.ts`.
- Selected PostgreSQL integration suites (`github-repositories`, `github-registration`, `github-pull-requests`, `github-issues`, `github-members`, `github-repository-sync`, `github-users`, `github`, `agent-orchestration`): **89 passed, 0 failures** (730 assertions).
- Browser tests were not run because no `web/` source, dependencies, or UI behavior changed (updated manifest permission expectation in `tests/browser/admin.e2e.ts` for `repository_creation: "write"`). Live GitHub API calls, Telegram rendering, and deployment remain outside local verification.

## Full rename to Telo and sunny Telegram-style logo (2026-11-21)

Completed a full clean rename from **RepoDesk** (and legacy `deepx` Docker/PostgreSQL/coding-runner defaults) to **Telo** (`stonega/telo`), preserving historical incident records (`postmortem/`, `docs/implementation/archive/`) and upstream Code Truth attribution (`services/code-truth/UPSTREAM.md`):

1. **Application, packages, skills, plugin SDK & deployment rename**:
   - Renamed package identifiers (`telo`, `telo-code-truth`, `@telo/plugin-sdk`, `my-telo-plugin`), plugin manifest filename (`telo.plugin.json`), portable author directory (`templates/plugin/.telo`), bundled skill folders (`skills/telo-*`), systemd unit files (`deploy/browser/telo-browser.service`, `deploy/updates/telo-*.service`/`.timer`), Compose/Dockerfile/CI defaults (`telo-agent:local`, `telo-code-truth:local`, PostgreSQL user/DB `telo`, `/opt/telo`, `/var/lib/telo-*`), and GitHub repository references (`stonega/telo`).
   - Kept backward-compatible decryption and session/auth transitions: `src/setup/credentials.ts` encrypts new secrets with `v3` (`telo:v3:<name>`) while continuing to decrypt legacy `v1` (`deepx:v1`) and `v2` (`repodesk:v2`) ciphertexts; `src/admin/routes/shared.ts` issues `telo_session` while reading/clearing legacy `repodesk_session` and `deepx_session` cookies; `device-auth.ts` and `antigravity-auth.ts` write `telo-*` formats while still reading legacy `repodesk-*` sealed bundles.
   - Rebuilt `templates/plugin/.telo` (`bun run plugin:distribution`), `templates/plugin` (`generate`/`build`/`validate`/`check`/`typecheck`/`test`), and all three example plugins (`word-count`, `repository-insights`, `repository-alerts`).
2. **New Telo logo (`web/assets/telo-mark.svg`, `web/assets/telo-mark.png`)**:
   - Replaced the old `R` square icon with a circular sunny golden-honey → apricot-coral badge featuring a sculpted white origami paper boat with multi-facet warm paper lighting and soft floating shadow in Telegram's folded-paper style, rendered at 512×512 PNG and verified across light/dark surfaces at 180px, 42px, 32px, and 16px.

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun install --frozen-lockfile` (root, `services/code-truth`, `templates/plugin`), `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`, `bun run build`, `bun run test:runtime` (16 ordinary + 16 configured startup cases, **zero external startup calls**), and `docker compose config --quiet` (standard, transcription, and browser overlays) pass.
- Full unit suite (`bun test tests/unit`): **1,005 passed, 9 Docker-gated skips, 0 failures** across 131 files (6,019 assertions); Code Truth service suite: **33 passed, 0 failures** across 5 files; portable plugin template suite: **1 passed, 0 failures**.
- Full PostgreSQL integration suite (`bun test --timeout 30000 tests/integration`): initial run passed **818/821** (exposing two `v2.` ciphertext assertions and one 15-char `@telo_test_bot` mention length); after fixing those three tests, `browser-repository.test.ts`, `nowledge-mem.test.ts`, and `system.test.ts` all passed (**69/69**, 0 failures).
- Selected Playwright browser suites (`loading`, `application-update`, `group-links`, `model-providers`, `plugin-packages`, `antigravity`): **91 passed, 0 failures** across desktop 1280px and mobile 390px in light and dark themes. This is bounded local selection covering branding, theme, loading, updates, group linking, providers, plugins, and Antigravity, not a full browser suite run.
- Live GitHub repository rename, Docker image builds, live VPS migration/deployment, and Telegram bot avatar/username updates remain outside local verification.

## Antigravity CLI built-in coding plugin (2026-11-21)

Added **Antigravity CLI** (`agy`) as a built-in coding plugin alongside Codex, sharing the existing coding runner (`Docker`, `OpenSandbox`, or `Native VPS`), per-repository `/env` volumes, continuous development workflow, and Model usage analytics with zero new runtime dependencies:

1. **Configuration, dual authentication & supervisor proxy (`src/coding/config.ts`, `src/coding/local/antigravity-auth.ts`, `src/coding/local/runner-server.ts`, `src/coding/local/supervisor.ts`, `src/coding/local/client.ts`, `src/admin/routes/plugins.ts`)**:
   - Added workspace-scoped `antigravity` configuration supporting **Google account (OAuth)** (sealed per-workspace credential bundles with generation fencing and automatic token-refresh persistence) and **Gemini API key** (encrypted write-only server storage proxied through the runner supervisor so task containers never see the raw key), plus optional model slug, reasoning effort (`low`/`medium`/`high`/`xhigh`/`max`), and custom HTTPS Gemini base URL.
   - Added `scripts/fixtures/plugin-startup.ts` coverage for ordinary and configured members across all startup modes with zero external startup calls.
2. **Headless `agy` conversation runtime & engine routing (`src/coding/local/antigravity-conversation.ts`, `src/coding/local/job.ts`, `src/coding/extension.ts`, `src/coding/executor.ts`, `src/coding/conversation-executor.ts`, `src/coding/worker-adapter.ts`, `src/usage/model-usage.ts`)**:
   - Implemented headless `agy` stream-JSON execution, transcript mapping, auth/rate-limit/usage-limit/context failure classification, `antigravity/repodesk-*` PR branches, automatic routing when Antigravity CLI is the sole enabled coding plugin (or explicit selection when both Codex and Antigravity CLI are enabled), and `model_usage_events` attribution.
3. **Admin Panel UI & user documentation (`web/antigravity.tsx`, `web/plugins.tsx`, `docs/user/antigravity.md`, `docs/user/README.md`)**:
   - Added **Plugins → Antigravity CLI** with read-only Configuration summary separate from its modal editor, Google OAuth sign-in/code-completion/disconnect flow, Gemini API key editor, coding task table with stop confirmation, shared Runtime/Cached environments cards, and [Antigravity CLI user guide](../user/antigravity.md).

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`, `bun run build`, and `bun run test:runtime` (16 ordinary + 16 configured startup cases, **zero external startup calls**) pass.
- Full unit + PostgreSQL integration suite (`bun test --timeout 30000 ./tests`): **1,829 passed, 9 Docker-gated skips, 0 failures** across 194 files (13,410 assertions), including `tests/unit/antigravity.test.ts`, `tests/integration/antigravity.test.ts`, and the updated `/overview` `allRepositories` assertion in `tests/integration/system.test.ts`.
- Selected Playwright browser suites (`antigravity.e2e.ts`, `plugins-catalog.e2e.ts`, `github-repository-sync.e2e.ts`, `application-update.e2e.ts`): **14 passed, 0 failures**; desktop 1280px light, mobile 390px dark, and mobile OAuth modal screenshots were visually inspected. This is bounded local selection; full CI Verify (including both browser shards and container jobs) runs on push to `origin/main`.
- Live Google OAuth / Gemini API calls, live `agy` CLI execution, and production cutover remain outside local verification.

## Autonomous skill extraction, Global/Project classification, progressive loading and coding cold-start injection (2026-11-21)

Implemented AI-autonomous skill extraction and Global vs. Project-specific skill classification with zero new runtime dependencies and minimal review friction:

1. **Global & Project-specific skill classification (`src/domain.ts`, `src/skills/types.ts`, `src/skills/scope.ts`, `src/skills/catalog.ts`)**:
   - Added backward-compatible `scope` (`{ kind: "global" }` or `{ kind: "project", repositoryId, repository? }`) and `audience` (`"chat" | "coding" | "all"`) fields to `skillSchema`, plus `auto` extraction provenance, `usage` counters (`loads`, `codingInjections`), and workspace `skillExtraction` state (`jobs`, `checkpoints`, `suppressed`).
   - Enforced repository read-access checks (`actorCanReadProjectSkill`) for project-scoped skills and recorded admin suppression entries automatically when an auto-extracted skill is disabled or archived.
2. **Autonomous background extraction & self-evolution (`src/skills/extractor.ts`, `src/skills/extraction-planner.ts`, `src/skills/extraction-service.ts`, `src/jobs/queue.ts`, `src/usage/model-usage.ts`, `web/usage-charts.tsx`)**:
   - Added `SkillExtractionService` on an independent 60s worker timer mirroring `MemoryService`'s durable lease-fenced architecture, with zero-cost deterministic signal gates across completed/review-ready Codex tasks (`coding_task`), completed multi-step Missions (`mission`), and idle high-signal conversations (`conversation`).
   - Automatically classifies, creates (`enabled: true`), or evolves (`update` appending immutable `published` snapshots) skills under deterministic safety rails: safe non-escalating tool ceiling, secret/binary/prompt-injection rejection, deterministic project-scope enforcement for repository-specific findings, protection of built-in presets and GitHub-managed skills, admin suppression memory, and workspace capacity bounds.
   - Added direct `save_skill` tool (`src/agent/tools.ts`, `src/agent/routing-prompt.ts`) for approval-free conversational saves/updates and metered all extraction calls under `sourceKind: "skill_extract"` in `model_usage_events`.
3. **Scoped pinning, progressive disclosure & Codex/Review Bot cold-start briefings (`src/workspaces/service.ts`, `src/agent/context.ts`, `src/skills/coding-briefing.ts`, `src/coding/executor.ts`, `src/review-bot/executor.ts`, `src/privacy/service.ts`)**:
   - Interactive `createRun` pins only enabled `chat`/`all` skills matching `global` or the run's active repositories; `buildContext` uses progressive disclosure (`previewSkillIndex` with `loadOnDemand: true`) for large catalogs or auto/project skills while `load_skill` rechecks project access and increments usage counters.
   - Compiled enabled `coding`/`all` skills (project skills prioritized ahead of global coding skills) into bounded cold-start `DevelopmentRun.memory` briefings for Codex tasks and Review Bot runs, and ensured workspace deletion sweeps `skillExtraction`.
4. **Admin Skills catalog & modal editor (`src/admin/routes/workspaces.ts`, `web/form-fields.ts`, `web/pages/workflows-skills.tsx`, `web/skill-preview.tsx`, `web/style.css`)**:
   - Added scope filtering (`All scopes` / `Global` / `Project · owner/repo`), `Auto` and `Project` badges, read-only auto-extracted provenance/usage summaries, and Scope/Audience controls in the shared modal editor, adhering to [UI design rules](../design/ui-rules.md).

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`, `bun run build`, and `bun run test:runtime` (16 injected + 16 configured startup cases, **zero external startup calls**) pass cleanly.
- Full unit suite (`bun test tests/unit` + updated `tests/unit/model-usage.test.ts`): **985 passed, 9 Docker-gated skips, 0 failures** across 127 files, including new `tests/unit/autonomous-skills.test.ts`.
- Selected PostgreSQL integration suites (`autonomous-skills`, `managed-skills`, `preset-skills`, `github-skills`, `team-workflows`, `model-usage`, `agent-orchestration`, `topic-memory`): **53 passed, 0 failures** (419 assertions).
- Selected Playwright browser suites (`skill-classification`, `skill-management`, `skills-search`, `preset-skills`, `github-skills`, `model-usage`): **41 passed, 0 failures** across 1280px desktop and 375px mobile in light and dark themes; rendered screenshots inspected for toolbar wrapping, badges, read-only cards, modal editing, and card padding. This is bounded selection covering all Skills and Model usage surfaces, not a full browser suite run.
- Live model extraction quality, live Telegram/Codex execution, container image builds, and production deployment remain outside this local verification. See [autonomous skill design](../design/autonomous-skills.md) and [user skills guide](../user/skills.md).

## Accurate token estimation, native multi-turn context, resilient compaction and Model usage analytics (2026-11-21)

Fixed token budget distortion, compaction fragility, context/prompt packing, and added source-complete Model usage analytics with zero new runtime dependencies:

1. **Accurate token estimation & compaction window fallback (`src/agent/tokens.ts`, `src/agent/runtime.ts`, `src/agent/compaction.ts`)**:
   - Replaced raw `Buffer.byteLength(JSON.stringify(...))` token estimation with a deterministic, zero-dependency mixed ASCII/code/CJK token estimator (`estimateTextTokens`, `estimateValueTokens`, `estimateContextTokens`), eliminating the 2–4× English/Chinese overestimation in budget reservations, `maxTokens` clamping, and compaction triggers while retaining conservative vision image allowance.
   - Added `contextWindowKnown` to `selectedModel()` and `effectiveCompactionWindow()` fallback (`DEFAULT_COMPACTION_CONTEXT_WINDOW = 128_000`) in `compactionPlan()` so custom models with unknown context windows still trigger compaction instead of using `Number.MAX_SAFE_INTEGER`.
2. **Fault-tolerant compaction (`src/agent/compaction.ts`)**:
   - Added `sanitizeCompactionSummary()` and `truncateUtf8Safe()` so invalid `[source:...]` citations are stripped and oversized summaries are safely truncated at UTF-8 code-point and citation boundaries instead of hard-failing with `compaction_invalid_summary`. Empty/unusable first-pass outputs retry once with explicit corrective guidance before failing closed.
3. **Native multi-turn context & structured system prompts (`src/agent/context.ts`, `src/agent/routing-prompt.ts`, `src/agent/runtime.ts`, `src/jobs/execute.ts`)**:
   - Split `buildContext()` into append-only native alternating `user`/`assistant` `historyMessages` (preceded by frozen memory/summary reference blocks when present) and an unescaped current-turn `prompt` with tail `<runtime_context>` metadata, improving multi-turn/code comprehension and prompt-cache prefix stability without polluting `run.transcript`.
   - Reorganized `src/agent/routing-prompt.ts` into concise Markdown sections with scannable bullets while preserving all security/confidentiality and behavioral invariants.
4. **Source-complete Model usage ledger & dedicated Admin Panel page (`migrations/030_model_usage.sql`, `src/usage/model-usage.ts`, `src/admin/routes/model-usage.ts`, `web/pages/model-usage.tsx`, `web/usage-charts.tsx`)**:
   - Added tenant-scoped `model_usage_events` table with historical backfill covering every model invocation source (`chat`, `workflow`, `mission`, `compaction`, `followup`, `research_subagent`, `memory_extract`, `memory_consolidate`, `self_check`, `coding_task`, `coding_conversation`, `review_bot`), capturing full token breakdowns (uncached input, cache read, cache write, output, reasoning), estimated input tokens, latency, tool calls, stop reasons, provider/model identity, USD spend, and explicit source links.
   - Extended `PiRunner`, `Executor`, `MemoryService`, `SelfCheckService`, Codex (`src/coding/local/conversation.ts`, `supervisor.ts`, `executor.ts`, `conversation-executor.ts`), `ReviewExecutor`, and `Store.save()` to capture and persist complete source-attributed usage and `pricingUnknown` flags, with workspace deletion cleanup.
   - Added `/admin/model-usage` ("Model usage") with time-range & source/model/status filters, 6 KPI summary cards (including estimator calibration ratio and prompt-cache savings), interactive SVG charts (stacked token timeline, dual USD spend & cache hit-rate trend, source attribution donut, model stacked bars, token composition bar, actor breakdown), and a paginated source-attributed ledger with record detail modal.

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`, `bun run build`, and `bun run test:runtime` (16 injected + 16 configured startup cases, **zero external startup calls**) pass.
- Full unit suite: **976 passed, 9 Docker-gated skips, 0 failures** across 125 files (5,815 assertions), including new `tests/unit/tokens-and-compaction.test.ts` and `tests/unit/model-usage.test.ts`.
- Selected PostgreSQL integration suites (`model-usage`, `topic-memory`, `workspace-records`, `team-workflows`, `agent-orchestration`): **42 passed, 0 failures** (287 assertions), verifying migration `030_model_usage.sql`, all 12 source kinds, reconciliation, API filtering, tenant isolation, and workspace deletion erasure.
- Selected Playwright browser suites (`tests/browser/model-usage.e2e.ts` and `tests/browser/loading.e2e.ts`): **20 passed, 0 failures** across 1280px desktop and 390px mobile in light and dark themes; rendered screenshots were visually inspected and refined (donut breakdown wrapping, ledger header wrapping, and non-breaking table cells). This is bounded selection covering the new Model usage page and shared loading/usage layout, not a full browser suite run.
- Live Telegram rendering, live upstream provider caching/token behavior, container image builds, and production deployment remain outside this local verification.

## Agent orchestration, autonomy presets, proactive automations and repo queues (2026-11-20)

All four phases of [Agent Orchestration, Autonomy, and Proactive Scheduling](../design/agent-orchestration.md)
and the [implementation plan](agent-orchestration-plan.md) are implemented locally without adding runtime
dependencies:

1. **Phase 1 — Execution core & routing**:
   - Added explicit read-only tool concurrency metadata (`src/agent/tool-metadata.ts`) with a bounded
     AbortSignal-aware semaphore (default concurrency `4`) and fail-closed sequential defaults for
     mutating and non-builtin tools across `PiRunner`, `ExtensionHost`, `applicationTools`, `searchTool`,
     and `webReaderTool`.
   - Added the bounded depth-1 read-only research subagent (`delegate_research` in
     `src/agent/subagent.ts`), enforcing `maxTurns=6`, `maxTools=12`, read-only `subagentSafe` tool
     allowlisting, prepended confidentiality boundaries, and parent run/workspace USD budget settlement
     without polluting `run.transcript`.
   - Refactored `src/agent/context.ts` onto layered prompt builders in `src/agent/routing-prompt.ts`
     while preserving prompt-confidentiality precedence and all existing workflow/group/coding invariants.
2. **Phase 2 — Durable missions, continuation wakeups and autonomy presets (`027_agent_orchestration.sql`)**:
   - Added tenant-scoped `workspace_missions` and `workspace_mission_waits` tables plus `workspace_runs.mission_id`.
   - Implemented `manage_mission`, `schedule_mission_followup` (bounded autonomous 1m–72h delayed checks,
     max 3 per mission, no extra confirmation required), and parallel read-only `inspect_missions`
     (`src/orchestration/`), plus event-driven continuation wakeups (`resolveMissionWait`, `tickMissions`)
     covering timers, decided approvals, terminal/review coding tasks, and GitHub webhook events with
     `all`/`any` join barriers, wakeup limits, unchanged-timer circuit breakers, and full re-authorization.
   - Removed the unconditional `codingTaskId` reply truncation for mission-attached runs so Pi can
     deliver concise natural acknowledgements while background steps proceed silently.
   - Added deterministic server-enforced autonomy policy (`src/autonomy/policy.ts`, `Supervised` default
     and `Check-in` workspace/per-repository overrides) enabling routine non-destructive L1/L2 writes
     with audit trails while immutably gating all L3 high-impact/destructive actions (PR merge/close,
     GitHub releases/tags, deletions, permission/autonomy edits).
3. **Phase 3 — Proactive automations & silent Watchers (`028_automations_triggers.sql`)**:
   - Extended `recurrenceSchema` and `src/workflows/schedule.ts` to support `once`, `daily`, `weekly`,
     `weekdays`, `monthly` (`1..28` or `"last"`), and `interval` (with optional quiet hours), preserving
     DST safety and legacy `daily`/`weekly` compatibility.
   - Added `report_watcher_result` and `deliveryMode: "on_condition"` Watcher execution with silent
     healthy runs (`run.silent`) and deduplicated alert cooldowns (`workspace_automation_events`).
   - Added event-triggered automations (`src/workflows/events.ts`) wired into verified GitHub webhook
     ingress (`check_suite_failed`, `issue_opened`, `issue_labeled`, `pull_request_opened`,
     `pull_request_ready`) and mission `github_event` wakeups.
4. **Phase 4 — Per-repository task queues, cross-repo coordination & worker adapter seam (`029_repo_queue.sql`)**:
   - Added `workspace_repo_queues` and `workspace_repo_queue_items` (`src/coding/queue.ts`) supporting
     sequential per-repository serialization, `pin`, `pause`/`resume`, `cancel`, fresh permission checks
     on promotion, and scope-isolated verified artifact carryover.
   - Added `dispatchCrossRepoMission` (`src/orchestration/cross-repo.ts`) for parallel `all`-join fan-out
     and dependent repository chains, plus `CodingWorkerAdapter` / `CodingWorkerRegistry`
     (`src/coding/worker-adapter.ts`) decoupling orchestration from Codex CLI.
   - Added Admin Panel **Missions & Orchestration** (`web/pages/missions.tsx`,
     `src/admin/routes/orchestration.ts`) and upgraded **Workflows** summary/editor cards
     (`web/workflow-summary.tsx`, `web/form-fields.ts`, `web/pages/workflows-skills.tsx`), following
     [UI design rules](../design/ui-rules.md).

Local verification on Bun 1.4.4, Node 22.22.3, and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`,
  `bun run build`, and `bun run test:runtime` (16 injected + 16 configured startup cases including
  `delegate_research`, `manage_mission`, `schedule_mission_followup`, and `inspect_missions`, with
  **zero external startup calls**) pass.
- Full unit suite: **950 passed, 9 Docker-image-gated skips, 0 failures** across 123 files
  (5,599 assertions).
- Full PostgreSQL integration suite: **804 passed, 0 failures** across 58 files (7,173 assertions),
  including new `tests/integration/agent-orchestration.test.ts` covering migrations `027`–`029`,
  multi-wait `all`-join wakeups, timer ticks, event dedupe/cooldown, repo queue carryover, and
  cross-repo dispatch.
- Selected Playwright browser suite (`tests/browser/agent-orchestration.e2e.ts` and
  `tests/browser/team-workflows.e2e.ts`): **19 passed, 0 failures** at 1280px desktop and 390px
  mobile in light and dark themes; rendered desktop and mobile screenshots were visually inspected
  and refined (`data-table-scroll` and non-wrapping `.pill`). This is bounded selection covering the
  changed Missions/Autonomy/Queues and Workflows surfaces, not a full browser suite run.
- Live Telegram rendering, real model multi-step behavior, live GitHub webhook delivery, container
  image build, and production deployment remain outside this local verification. See
  [user guide](../user/agent-orchestration.md) and [runnable examples](../../examples/agent-orchestration.md).

## Core storage split, modularization and slim runtime image (2026-11-20)

Four structural refactors were applied locally without changing external API or UI contracts:

1. **Relational workspace records and incremental outbox (`026_workspace_records.sql`)**:
   Moved `messages`, `runs`, `deliveries` and `audit` out of `workspaces.data` JSONB into
   indexed, tenant-scoped relational tables (`workspace_messages`, `workspace_runs`,
   `workspace_deliveries`, `workspace_audit`) with `ON DELETE CASCADE`, order-preserving
   `seq`, and indexed lookup columns (`status`, `state`, `run_id`, `draft_id`/`draft_bot_id`).
   `Store` performs transaction-locked delta syncs (`FOR UPDATE` on the matching SQL client)
   and enqueues only newly queued runs and newly pending deliveries to `outbox`, while
   preserving compatibility with raw inline JSONB fixtures and encrypted private browser records.
2. **Delivery policy decoupling and named composition dependencies**:
   Extracted domain delivery authorization and lifecycle hooks into
   `src/jobs/delivery-policies.ts` (`deliveryKind`, `DeliveryPolicyRegistry`,
   `defaultDeliveryPolicies`) with per-check deployment caching, removing subsystem imports
   from `DeliveryWorker`. Added typed named dependency objects (`AppDependencies`,
   `WorkerDependencies`, `PluginServiceDependencies`, `AdminRoutesOptions`) across
   `src/server.ts`, `src/worker.ts`, `src/agent/plugin-runtime.ts`, `src/app.ts` and
   `scripts/fixtures/plugin-startup.ts`, with backward-compatible overloads for existing callers.
3. **Oversized file modularization**:
   Split `src/admin/routes.ts` (2,335 → 123 lines) into six Hono sub-routers under
   `src/admin/routes/` while preserving middleware ordering. Split `web/app.tsx`
   (4,733 → 743 lines) into `web/admin-shared.tsx` and six page modules under `web/pages/`.
4. **Opt-in transcription Docker runtime and status archiving**:
   Switched the default `app` Dockerfile target to slim Node 24 (`runtime-base`, ~465 MiB)
   without Python/PyTorch, exposing `app-transcription` and `compose.transcription.yaml` for
   opt-in local Qwen3-ASR. Archived September and October 2026 verification logs into
   `docs/implementation/archive/` and updated affected relative links (`broken=0` across `docs/`).

Local validation on Bun 1.4.4, Node 22.22.3, Podman 6.2.0 and disposable PostgreSQL 17:

- `bun run check` (only the nine pre-existing incident-script warnings), `bun run typecheck`,
  `bun run build`, and `bun run test:runtime` (16 injected + 16 configured startup cases,
  zero external calls) pass.
- Unit suite: **932 passed, 9 Docker-image-gated skips, 0 failures** across 118 files
  (including new `tests/unit/delivery-policies.test.ts`; `tests/unit/browser-release.test.ts`
  verified with `GIT_CONFIG_GLOBAL=/dev/null` in the sandbox).
- PostgreSQL integration suite: **796 passed, 1 initial failure** in `telegram-reactions.test.ts`
  (exposing an unlocked-save snapshot diff bug in `Store.save`), followed by **69/69 passing**
  across `telegram-reactions.test.ts`, `workspace-records.test.ts` and `system.test.ts` after
  scoping snapshot diffs strictly to transaction-locked `FOR UPDATE` clients.
- Selected Playwright browser suite (7 files covering all split `web/pages/` modules):
  **64 passed, 1 pre-existing failure, 9 skipped-after-serial-failure** (`admin.e2e.ts:1554`
  expects `default_events` without `"issues"`, which was added in an earlier commit `eaf3145`).
  This is selected browser coverage, not a full suite pass.
- Container checks: `docker compose config --quiet` passes for both `compose.yaml` and
  `compose.yaml + compose.transcription.yaml`. The slim `app` target built and passed its
  offline Node 24.21.0 `dist/runtime-contract.js` check (`--network none`, size 487,689,472 bytes).
  The opt-in `app-transcription` image build and live deployments were not executed.

## Codex Telegram message actions (2026-11-17)

Codex task acknowledgements, progress edits, questions, blockers, status replies
and outcomes omit inline Status/Cancel. View conversation remains available;
confirmed PR messages retain Review/Merge. Ordinary chat, explicit task commands,
authorized task selectors and native streaming Stop retain their behavior.
Delivery also strips these controls from retained queued intents and retries.
The existing durable cleanup removes older delivered keyboards after a confirmed
update, preserving text and URL links; authenticated legacy callbacks remain
supported until their stored controls are revoked.

The focused feedback/development selection passed **33 tests**, covering task
states, delayed progress, repair edits, legacy queue/retry behavior, duplicate and
concurrent delivery, PR links, cleanup recovery and authorization boundaries.
Lint (nine existing incident-script warnings), strict TypeScript, build and the
Node runtime contract passed. The full Bun suite passed against disposable
PostgreSQL: **1,758 passed, nine Docker-gated skips, zero failures across 179 files**.

Browser selection relative to starting commit
`89fdee187032a95049b0713ab2a8194e32eaa0e8`: no browser cases selected because this
change affects native Telegram keyboards and backend delivery only; web source,
dependencies and configuration are unchanged. No previous browser results are
claimed as new evidence. Native Telegram desktop/mobile rendering remains
unverified. No live Telegram messages, deployment or external account changes
were performed. This entry records local verification before commit and push.

## Plugin notification events (2026-11-14)

GitHub repository plugins can declare `notifications.publish` and named events.
A successful private tool result can return bounded, typed notification candidates;
the host validates the complete result, current capability grant and source pins,
then records a deduplicated personal Telegram delivery. Candidates cannot choose
an actor or chat. Another member's subscriptions never receive the invoking
member's source results. Group invocations do not publish these events.

The SDK exports candidate types and generated `NotificationEvent` names. Manifest,
result and capability validation, the private supervisor and the portable
SDK/schema/CLI template share the additive preview API 1 contract. Older hosts
reject the new capability before execution. The `repository-alerts` example reads
current GitHub counters and reports an observed threshold without inventing its
historical crossing time. This profile adds no plugin timer, autonomous poller,
public plugin webhook or Telegram credential access.

Members manage their own subscriptions through `manage_plugin_notifications` in a
current private text request or through the package details' Notifications card.
Saved values remain separate from New/Edit dialogs. Revisions and installation
generations reject stale edits; removed event names are discarded from upgraded
editor drafts. Pending saves lock dismissal and preserve failed drafts. Pausing,
deleting, losing source access or changing installation/configuration/grants fences
older deliveries. Uninstall explicitly pauses subscriptions so reinstalling
identical bytes cannot revive them. Receipts in migration
`025_plugin_notifications.sql` contain event hashes rather than text; the shared
worker purges them after 30 days and on workspace deletion. Existing Telegram
retry/unknown-outcome handling applies.

Final combined-source checks passed: lint (nine existing incident-script warnings),
strict root and new-example TypeScript, build, Node runtime contract, and the full
Bun suite (**1,755 passed, nine Docker-gated skips, zero failures across 179 files**).
The job-image and package production-composition suite was separately run with the
immutable image below: **21 passed, zero failures**, including all gated sandbox
checks and the new candidate-event case. The pinned Bun 1.3.14 portable template
passed from an independent directory. The bundled Code Truth catalog regenerated
without a diff and the real-index/MCP/commit-provenance service smoke passed.

**42 distinct selected browser cases passed** across seven files. The final fresh
13-case run covers GitHub notification management, plugin event subscriptions,
upgrade-event recovery and the full package install/configuration/rollback flow.
The 29 unchanged GitHub permissions/repository refresh, catalog and version/update
cases from the first phase are reused; their code/dependencies/configuration did
not change. This is bounded selection, not a full browser-suite claim. Desktop
1280px and mobile 390px saved summaries, editors, retained errors and control
placement were inspected. Earlier runs made during active edits/builds and their
intermediate failures are superseded by the stable-source passing runs.

Local validation artifacts (not production release images):

- App: `sha256:928bf9ac9c02ca6fb39648ec48442f29372e182b570c29ce6031e92ef21c3851`.
  Its isolated Node 24.21.0 contract passed 16 ordinary and 16 configured startup
  cases with **zero external startup calls**, including a granted notification
  producer and both management tools.
- Plugin job: `sha256:ee899c297120a1dbc972f01d501f81d9f6dd9f9c5ee13c15ee8a8df2a896a637`.
- Plugin supervisor: `sha256:593b59dea019e90d0623f8619f7768bb01132258e3c27c8799dfbc91ebf76dbe`.
  Its isolated authenticated health smoke returned protocol 1, HTTP 200 with the
  synthetic token and HTTP 403 without it. Docker execution/broker behavior was
  tested separately through the exact job-image suite.

Compose configuration validated with an empty environment file and synthetic
password. This entry records local verification before commit and push. No production deployment,
account connection, webhook registration, live model/provider event or Telegram
send was performed. Live model intent, real provider events and native Telegram
rendering remain acceptance gates. See [contracts and boundaries](plugin-notifications.md)
and the [author guide](../user/plugin-development.md#publish-opt-in-notification-events).

## Personal GitHub notifications (2026-11-14)

Members can subscribe to new PRs and issues in connected repositories through a
current private Telegram text request or **Plugins → GitHub notifications**. Each
member manages only their own repository/event subscriptions. New/Edit use shared
modal controls; saved summaries remain read-only. Pause, resume and deletion fence
queued recipients and deliveries. Notifications use the private main chat, include
Draft labels and links, and require no model, Code Truth, Codex or Review Bot run.
Natural-language subscription management uses the ordinary chat model.

The shared GitHub ingress validates raw-body HMAC signatures and persists bounded,
tenant-scoped event metadata with delivery/semantic deduplication. Worker
transactions create normal outbox-backed Telegram intents. Current membership,
repository scope, bot identity, subscription revision and linked-user read access
are checked before delivery. App lifecycle revocation pauses affected subscriptions;
refresh/reconnection and explicit resume are required. Removed permissions and
reactivation cannot revive cancelled intents. Repository renames retain numeric
identity. Processed payloads are erased immediately; 30-day event retention also
runs while a workspace is paused. Workspace deletion removes subscription and
receipt state.

Migration `024_github_notifications.sql` adds event receipts and durable App webhook
recovery state. New GitHub App manifests include `issues`; existing Apps must add
it manually. The notification Delivery card exposes the URL and an operator-only
shared secret editor, compatible with Review Bot's encrypted storage. Saving a
secret does not update GitHub. A separate bounded recovery loop checks App delivery
history every five minutes, with cursor pagination, three attempts per GUID and
three redelivery requests per check within a three-day window. Telegram uncertain
sends retain the existing unknown-outcome policy and are not automatically replayed.

Final frozen-source validation on Bun 1.4.4, Node 22.22.3 and disposable PostgreSQL
17 passed: `bun run check` (nine existing incident-script warnings),
`bun run typecheck`, `bun test` (**1,744 passed, eight Docker-gated skips, zero
failures across 178 files**), `bun run build` and `bun run test:runtime`.
All 13 notification integration tests passed. The production-factory contract
passed 16 ordinary and 16 configured startup cases with **zero external startup
calls**. Earlier runs performed while fixes were still being made are superseded
by the final complete run; an intermediate Codex test timeout did not recur.

**33 distinct selected browser cases passed** across notification management,
GitHub repository refresh, Review Bot/Codex configuration, plugin catalog and
application version/update flows. The notification suites were repeated after
scoped visual adjustments; unchanged related results were reused. Desktop 1280px
and mobile 390px saved/empty, editor, pending and error layouts were inspected,
including light/dark styling and right-aligned mobile management actions. Baseline
`f615f56588f3b33afe6e4488553a8369fa03b23c` has documented group-feedback verification;
only instructions and package version differ between it and the starting release
`c81cbf6d470f85353590958df82f13d1933ccfd1`. No dependency change intervenes.
This is selected browser coverage, not a full browser-suite pass.

See [implementation contracts and selection](github-notifications.md),
[the standalone user guide](../user/github-notifications.md) and
[the acceptance journey](../../examples/github-notifications.md).
These checks record local verification before commit and push. No production change,
account connection, webhook registration, live GitHub/model call or Telegram send
was performed. Live event delivery and native Telegram rendering remain acceptance
gates. The pre-existing `CLAUDE.md` deletion was preserved.

## Repository-bound group feedback (2026-11-13)

Workspace managers can bind one selected public GitHub repository from a group's
Edit dialog. Saved rows show the repository; all participants and Topics inherit
it, including new Topics. Personal repository selections and stale picker callbacks
cannot override the target. Bindings pin the bot, installation, connection and
repository generations, with optimistic revisions and an audit trail. Replacing,
removing or relinking a binding fences older runs/tasks; unchanged saves preserve
work. An unavailable optional repository permits a new ordinary conversation with
truthful unavailable context, while repository work requires a current binding.

Actionable bugs and feature requests enter read-only Codex investigation and risk
assessment. Current active membership and the requester's verified GitHub write
access remain mandatory. The structured allow/clarify/reject decision pins the
consumed input revision and exact authenticated evidence before implementation or
publication authority. Rejection stops without a write grant; missing, malformed
or stale assessments fail closed. Clarifications, answers after implementation
questions and later requirements repeat intake. New inputs during work prevent an
older patch from publishing. Checked changes follow existing PR publication and
human merge approval. No dependency or SQL migration is added.

The applicable UI acceptance criteria are saved text separate from modal editing,
shared dropdowns and controls, retained drafts on errors, pending dismissal locks,
Save/Cancel ordering, focus return and container spacing. Desktop 1280px and mobile
390px screenshots were inspected across both themes, including saved summaries,
editor errors, loading, empty, pending and unavailable bindings. All **41 selected
browser tests passed** in `group-repository.e2e.ts`, `group-links.e2e.ts` and
`groups-members.e2e.ts`. Selection starts from freshly fetched, clean shared main
`7d0beb6a71b778bb32b4d5f3e8ffef93395bf268`; these suites cover the changed group
editor, linking/collection controls, member page, routing, loading and workspace
isolation. No earlier browser results are reused, and this is not a full browser
suite run. Intermediate failures exposed focus restoration and test assumptions
about the old collection-to-Cancel tab order; both are corrected in the passing run.

Validation on Bun 1.4.4, Node 22.22.3 and disposable PostgreSQL 17 passed:
`bun run check` (nine existing incident-script warnings), `bun run typecheck`,
`bun test` (**1,731 passed, eight Docker-gated skips, zero failures**),
`bun run build` and `bun run test:runtime`. The full deterministic run includes
the unavailable-binding greeting regression. The bundled Code Truth catalog was
regenerated without a diff; its local service smoke passed real indexing, MCP
and commit provenance. The Node
production-factory contract passed all 16 startup cases with zero external calls.
Implementation was verified on `feat/group-repository-feedback`. No application release
image, production change, GitHub write, Telegram send or live model acceptance was
performed. Semantic risk quality and native Telegram rendering remain live gates;
model assessment does not prove universal detection of harmful suggestions.
Deploy app/worker, supervisor and job builds together for the feedback protocol.

See [group behavior](../design/group-conversations.md#repository-feedback-groups),
[the user guide](../user/groups.md#bind-a-repository-for-feedback) and the
[acceptance journey and HTTP requests](../../examples/telegram-group-feedback.md).

## Chatbot prompt confidentiality (2026-11-13)

Private, group and scheduled runs now prepend shared security instructions before
personality, approved instructions and pinned skills. The prompt covers direct,
partial and transformed extraction, authority impersonation, injected reference
content and disclosure through tools or delegated tasks. It permits high-level
capability explanations, authorized inspection of user-managed instructions/skills
and analysis of suspicious content, and directs the model to continue separable
legitimate work after declining extraction. Application authorization is unchanged.

Four deterministic regressions check prompt ordering across all three run types
and preservation of suspicious source text as reference data. These checks verify
assembly and do not demonstrate live-model resistance to every injection.

Verification uses an isolated `569f754` snapshot plus this patch, Bun 1.3.14 and
disposable PostgreSQL. Lint (nine existing incident-script warnings), strict
types, build and the Node runtime contract pass, including zero external startup
calls. The full test run records **1,715 passes, eight Docker-gated skips and one
template import error** because the template's separately declared SDK dependency
was not installed in the snapshot. After a frozen-lockfile install scoped to
`templates/plugin`, that test and the four prompt regressions pass (**five tests**).
The full suite is not repeated after template-only dependency preparation;
application source and root dependencies remain unchanged. This is not a single
successful full-suite run.

Change selection starts from clean, freshly fetched main `44f32bd`; concurrent
GitHub plugin work subsequently advances this checkout to `569f754`, preserving
the prompt edits. This task changes only chatbot prompt text, deterministic
context tests and documentation. No browser test is selected for the prompt
change and no pre-change test result is reused; browser coverage for the separate
plugin work belongs to its verification ledger. Live model behavior, Telegram
delivery and deployment remain unverified for the prompt change.

## GitHub repository plugin preview (2026-11-13)

Implemented locally on the Pi 1.5.2 source: versioned manifest/semantic validation,
source-only author SDK and portable template/CLI, immutable GitHub source preview,
tenant artifact cache, disabled-by-default install/update/rollback, settings/grants,
encrypted scoped HTTP bindings, static Pi adapters and a private Docker supervisor
with bounded per-call jobs. The app and worker share the existing `pluginRuntime`
composition; optional services/credentials remain lazy during registration.

The final full suite passes **1,712 tests across 175 files** with eight Docker-gated
cases covered separately by **19 exact-image tests**. Lint (nine pre-existing
incident-script warnings), strict types, production build, template verification,
**24 distinct selected browser scenarios**, local/exact-app runtime contracts,
exact-supervisor smoke, storage initialization and the opt-in Compose validation
pass. See [source/image identities and verification scope](github-plugins-verification.md).

This is an opt-in read-only preview, not stable SDK 1 or a production release.
Official template/npm publication, two independently authored remote repositories,
real GitHub/Telegram/service pilot and target-host recovery drills remain open
release gates. No live account connection, message or deployment is performed.
See [delivery ledger](github-plugins-plan.md),
[developer guide](../user/plugin-development.md) and
[operator guide](../user/plugin-administration.md).

## Pi 1.5.2 dependency upgrade (2026-11-13)

The npm `latest` tags for `@earendil-works/pi-agent-core`, `pi-ai` and
`pi-coding-agent` resolve to **1.5.2**. All three direct dependencies and the Bun
lockfile move together from 0.85.1. See the upstream
[agent](https://github.com/earendil-works/pi/blob/v1.5.2/packages/agent/CHANGELOG.md),
[AI](https://github.com/earendil-works/pi/blob/v1.5.2/packages/ai/CHANGELOG.md) and
[extension](https://github.com/earendil-works/pi/blob/v1.5.2/packages/coding-agent/CHANGELOG.md)
changelogs for the intervening changes.

The adapter uses Pi's `finishTurn` boundary in place of `shouldStopAfterTurn`,
retaining hard exits, cancellation, limits and queued-input handling. Provider
fixtures read prompts and tools from normalized transcript system messages.
The headless `context` hook continues to receive only conversational messages;
application-owned system instructions and granted tools remain outside its
replacement list. User-start hooks include `messageType: "user"`. The new nested
tool APIs remain unsupported rather than bypassing application execution guards.
Persisted Browser wait results use Pi's JSON-compatible details type. The runtime
contract reports Pi's installed version instead of a hardcoded historical value.

New deterministic regressions verify prompt/tool preservation across context
replacement and denial of nested tool access. Existing extension, steering,
pause/resume, cancellation, permission and duplicate-event coverage remains in
the verification scope. Tool schemas remain TypeBox-built JSON Schema; Pi 1.5
now validates these through Pi Schema. No migration or new application-owned
dependency is added.

The Pi upgrade's complete run passes **1,651 tests across 167 files** with Bun
1.3.14 and disposable PostgreSQL. Frozen-lockfile installation, Biome (nine existing
warnings in the incident diagnostic script), root and Code Truth strict typechecks, the
production build and **70 selected browser scenarios** pass. Local Node 22.22.3
and the built application image on Node 24.21.0 pass the runtime contract,
including **16 injected and 16 configured production-startup cases with zero
external startup calls** after the concurrent composition cleanup described below.
The image contract runs with networking disabled; its image ID is
`sha256:b66aee4f42235e5158bd33326447ba8562f8d943efad392bf4e0b20b84a1d45f`.
`docker compose config --quiet` also passes.

Concurrent cleanup changed server/worker plugin wiring and startup fixtures
during the final full run. Its 1,651-test total covers the Pi upgrade before
those changes, not the entire combined checkout. The combined checkout subsequently
passes fresh lint, types, build, both startup tests, the local runtime contract
and the rebuilt image's offline contract. The full suite is not repeated for that
separate cleanup; its remaining validation belongs to that workstream.

Browser selection compares the local candidate with clean main `4bde2fc`, whose
runtime source is the previously verified `c3473d9`; the later baseline commits
contain documentation only. Selected files are `model-providers.e2e.ts`,
`plugins-catalog.e2e.ts`, `skill-management.e2e.ts`, `team-workflows.e2e.ts` and
`browser.e2e.ts`, covering model/catalog settings, extension configuration,
skills, schedule controls and Browser continuation consumers. No earlier test
result from the baseline is reused. Candidate browser and image results remain
valid after the service-test fixture correction because their runtime source,
dependencies and configuration are unchanged. The later composition cleanup
gets the fresh image checks above; browser-facing code and fixtures remain unchanged.
Other browser flows, live
model/Telegram behavior and deployment remain outside this local verification.

## Authenticated repository statistics for schedules (2026-11-13)

The existing `query_github_metadata` tool now accepts `kind: repository` to read
current stars, forks and notification subscribers through the connected GitHub
App. Tokens request only Metadata read permission for the selected repository.
Responses verify repository identity and safe nonnegative counters and include
a canonical URL and retrieval time. Existing actor, repository, workflow-source
and delivery checks remain enforced. Instructions name this query for ordinary
requests and schedules; a current total does not establish a historical delta.
No dependency, SQL migration, browser policy or UI change was added.

Validation with Bun 1.3.14 and disposable PostgreSQL passes all **27 new
regressions**, lint, strict types, build and the Node runtime contract, including
**16 production-startup cases with zero external startup calls**. The full run
completed with **1,644 passes and one failure across 167 files**. Its unchanged
native-runtime supervisor test reported `coding_runner_unavailable`; all six
native-runtime tests pass on an isolated retry. This is not a full-suite pass.
Lint retains nine existing warnings in the unrelated incident diagnostic script.

Change selection uses baseline `0424ce9`: only the GitHub API/tool path, its
bundled instructions, startup assertions, deterministic tests and documentation
changed. No browser test is selected because browser-facing UI, routes,
dependencies, configuration and fixtures are unchanged; no prior browser result
is reused. The production-composition regression exercises scheduled private
Topics, an ordinary member, dispatch/execution/delivery duplicates, Store restart
and revoked delivery access with fake GitHub, model and Telegram transports.
Native Telegram/model acceptance remains unverified. The later operator-authorized
VPS deployment and live authenticated read are recorded below; the initial local
verification did not send messages, mutate schedules or replay historical runs.
See [the incident](../../postmortem/2026-11-13-scheduled-github-repository-statistics.md)
and [runnable examples](../../examples/team-workflows.md#current-repository-stars-forks-and-watchers).

PR integration follow-up: CI quality, container verification and browser shard 1
pass on `0b50795`. Browser shard 2 records 206 passes and four failures in the
unchanged preset-card test: its total expanded-height cap excludes the documented
exception for complete long instructions. Preset data and UI source match main.
The regression now checks compact settings and wrapped tools separately from
complete, vertically and horizontally unclipped instruction text, while retaining
keyboard, toggle/error and editor-boundary checks. All nine focused preset
browser scenarios pass; expanded widget previews were inspected at 1280px and
375px in light/dark themes. Main independently corrected the same test in
`5b77390`; integration preserves that newer test unchanged. No product UI or
preference rule was changed. The final merged source subsequently passed complete
[Verify run 43367444453](https://github.com/stonega/repodesk/actions/runs/43367444453):
**1,616 deterministic tests and 450 browser scenarios**, quality/types/build,
runtime and container checks. The earlier failing browser run remains a failure.

Operator-authorized VPS bundle `1794550454130-92998264` deploys that immutable
main source `c3473d9aaf4c3382e09a7dc98c8a988c04da5362`, replacing the v0.1.49
source that predates this fix. The exact images pass the offline startup contract,
Code Truth, Compose readiness, migration rerun and disposable backup/restore.
A read-only production probe through the current schedule's authorization and
`GitHubMetadata.repository` returns live GitHub totals. The schedule remains
active, version 1, at 08:00 Asia/Taipei; no model call, manual Telegram send,
schedule mutation or historical replay is used. Package version remains v0.1.49;
no new stable release is published. See [deployment evidence](vps-deployment.md#scheduled-github-statistics-deployed-2026-11-13).

## Repository tasks, release effects and preference memory (2026-11-12)

The existing continuous task engine now supports investigation and release
objectives. Pi preserves original requests; Codex reads repository instructions
and prepares/checks work; application services retain authorization, waits and
external effects. Tasks survive process exit and reconstruction. A release may
produce a verified empty patch, wait for its exact PR/commit/CI, and continue
without keeping Codex running. New objectives require supervisor protocol v1.

Trusted credential-free export reads actual guide/asset files, with path and size
bounds and SHA-256 digests. Migration 023 adds a tenant-scoped release action
ledger. Tags, GitHub Releases and assets use exact target/payload checks,
reservations and readback; uncertain writes cannot be blindly replayed. Current
version/channel decisions fence earlier requests and draft-PR instructions.
Preparation-only requests and unsupported registry/deployment procedures never
gain release authority. Confirmed partial effects survive failure and Stop.

Source-linked decision cases and revisioned preferences retain authors, scope,
applicability and exceptions. Explicit mutation uses current human text;
tool-free extraction can only infer candidates. Optional Pi/Codex packs recheck
source dependencies and revisions. Correction/forgetting invalidates delayed
output, transcripts and runner checkpoints before fresh execution. Retention
removes memory/release content while retaining content-free replay tombstones.
Investigation/release objectives, preference derivation and Pi/Codex preference
recall default to enabled, per the owner's 2026-11-12 instruction. Missing settings
on existing workspaces use these defaults; explicit disables remain effective. No dependency
or separately deployed service was added.

Validation after integrating the scheduled private widget changes from main:
**1,618 tests across 166 files pass** with Bun 1.3.14 and isolated PostgreSQL.
Biome, strict TypeScript and the production build pass; Biome retains
nine existing warnings in the unrelated incident diagnostic script. Targeted
regressions additionally exercise enabled defaults for missing/legacy settings,
preserved explicit disables, transitive Pi/task memory invalidation, speaker/bot
boundaries and JSONB-stable configuration replay. Default-enabled production
startup remains covered by all 16 cases with zero external requests. Twelve existing
Codex runtime browser scenarios pass at desktop/mobile widths.

The application image passes the 16-case production factory contract with zero
external startup calls. Docker job/supervisor smoke passes the real pinned CLI
sandbox and OCR probes plus fake-service release export, empty-patch verification,
restart, erasure and existing coding/auth/publication journeys. App/worker HTTP
readiness, repeated migrations, backup/restore, Compose configuration and the
regenerated Code Truth catalog/service smoke also pass.

See [implementation and operations](repository-tasks.md),
[release requests](../user/repository-tasks.md),
[preference controls](../user/preference-memory.md) and
[deterministic examples](../../examples/repository-tasks.md).
Live model interpretation, Telegram/GitHub pilot acceptance and production
rollout remain P5 gates. No deployment, real release, account connection or live
model/Telegram request was performed in this implementation.

## Scheduled private Telegram widgets (2026-11-12)

Scheduled answers can now stage and deliver HTML widgets to their saved private
chat or private Topic. New private occurrences pin the enabled built-in widget
preset alongside the selected procedure; saved workflow versions and old run pins
remain unchanged. Known unchanged presets upgrade once while preserving custom
content, disablement and immutable history. Application guidance overrides the
obsolete schedule restriction in old widget pins and distinguishes local policy
errors from Telegram API rejections.

The tool requires the current active workflow version, owner and exact saved
private destination. It binds the deployment bot when first staged, rechecks it
on replay, revision, publication and delivery, and preserves the existing safe
caption fallback and uncertain-delivery rules. Group widgets remain denied;
free-form workflows retain their original cost-query access and cannot acquire
write capabilities from presentation support. No dependency or migration was added.

Validation: all **1,569 tests across 163 files** pass with disposable PostgreSQL
and Bun 1.3.14, including **60 focused widget/workflow tests**.
Coverage follows dispatch, application tools, Executor, Store restart and durable
DeliveryWorker, including ordinary members, both private destination types,
selected/old skill versions, duplicate events, changed workflows, bot rotation,
Topic-preserving caption fallback and uncertain sends. Biome, strict TypeScript,
production build and the 16-case offline Node startup contract pass with zero
external startup calls. No live Telegram/model call or deployment was performed.
See [implementation](telegram-widgets.md) and the
[incident analysis](../../postmortem/2026-11-12-scheduled-private-widgets.md).

## Outstanding branch consolidation (2026-11-12)

The outstanding local and remote branch histories, the three local-main commits
and the previously uncommitted workspace changes are consolidated on main.
All original branch tips are ancestors of the integration result. Equivalent
patches and superseded deployment snapshots retain the later implementation;
the download investigation remains available beside current chat diagnostics as
`deploy/browser-operator/download-diagnostic.py`. Local backup references preserve
the original workspace snapshot.

Validation: **1,554 tests across 163 files pass** with Bun 1.3.14 and isolated
PostgreSQL, using the CI 30-second timeout. Biome, strict TypeScript, production
build and the Node runtime contract pass. **36 browser scenarios** pass for
workflow ownership, Code Truth saved summaries/modal editors and native runtime
settings at desktop/mobile widths; screenshots were inspected. The built Docker
image passes all 16 integration-startup cases with zero external startup calls,
migration and app/worker HTTP readiness checks; Compose configuration and changed
Python syntax also pass. No production cutover or live Telegram/model request was
performed during this consolidation.

## Scoped repository schedules (2026-11-12)

Update 2026-11-21: transient member permission-sync failures (`github_unavailable`,
`github_rate_limited`) and overdue snapshots no longer suspend GitHub-scoped
schedules. Production suspended an idle daily report twice after one failed
5-minute sync. `revokeWork` now suspends only on confirmed loss (denied sync,
removed permission, disconnection, connection or repository revision change).
Unconfirmed access still blocks reads and cancels queued runs; scheduled
dispatch keeps `nextAt` and retries until the missed-run window ends.
Permission-sync audit entries now compare canonical snapshots, removing an
entry recorded on every sync because stored JSONB reorders keys.

Unrelated repository metadata changes no longer suspend a report or cancel its
queued run and pending output. Read scopes and fresh permission snapshots check
the connection generation and selected repositories' change revisions. Removed
IDs retain revocation tombstones; current membership, repository permissions and
group-publication checks remain enforced. Coding/verified write actions retain
their current-global-revision permission-sync requirement.

Confirmed permission losses target affected assistant work and dependent output,
while connection/identity changes retain full actor revocation. Unknown historical
provenance remains conservative. Suspensions now have specific saved causes,
timestamped audit entries and safe runtime diagnostics with tenant/run context.

Lint, strict types, builds and the offline runtime contract pass. All **1,500 main
tests** and **1,503 preserved-production tests** pass with Bun 1.3.14 and isolated
PostgreSQL. Regression coverage includes ordinary-member schedules, unrelated and
selected repository removal, revoked/stale access, connection/owner changes,
restart, duplicate dispatch and dependent output. No dependency or migration was
added. See [the incident record](../../postmortem/2026-11-12-workflow-global-repository-revision.md).

Deployed as bundle `1794469596569-79773357` over the preserved production source.
Exact-image startup/Compose/restore checks and all 55 deployed artifacts verify;
all five services are healthy. The reported Wallshader schedule was revalidated
and restored to active, next due November 13 at 08:00 Asia/Taipei. Its cancelled
occurrence was not replayed. See [deployment evidence](vps-deployment.md#scoped-repository-schedule-fix-deployed-2026-11-12).

## Optional Nowledge Mem plugin (2026-11-12)

**Plugins → Nowledge Mem** now configures an optional built-in adapter for one
member's private Telegram memory list/search/read and exact-content saves to a
selected Mem Space. The operator's modal discovers Space names, stores the API key
encrypted, shows saved summaries and provides an independent title switch.
The headless adapter uses the documented REST API; it does not install the terminal
Pi package, inject remote Rules or automatically capture chat transcripts.

Every tool checks current tenant/member, private destination, interactive run,
fence, bot identity and plugin revision. External saves require a direct current
human command such as `Save to Nowledge Mem: text`; forwarded commands cannot
provide consent. Durable receipts prevent duplicate sends and leave unknown write
outcomes reserved. Private evidence is rechecked transitively for retained answers,
handoffs and delivery. Missing Mem infrastructure cannot block unrelated chat.

Validation: `bun run check`, `bun run typecheck`, `bun test` and `bun run build`
pass, with **1,477 deterministic tests** using disposable PostgreSQL. Coverage
includes the production Pi factory, configuration authorization, concurrent saves
and receipt recovery. The packaged Node runtime contract passes all 16 combined
production startup cases with zero external startup calls.
Six focused browser scenarios pass at 1280px/390px, including both themes for
Nowledge Mem, with saved/editor, loading/empty, pending and error screenshots
visually reviewed. See [upstream review, setup and boundaries](nowledge-mem.md).
Live Mem/Telegram acceptance requires operator-provided credentials. No external
account connection, live memory save or deployment was performed.

## Missing token prices count as zero (2026-11-11)

The operator requested zero-dollar accounting for missing token prices. Pi uses
each available input, output and cache rate independently, defaulting missing
rates to zero. Chat, background memory and admin self-check calls allow finite
and zero-dollar budgets and record settled costs with token counts. Historical
unpriced calls without reconciled costs count as zero for remaining budgets,
Telegram cost queries, `/usage`, the Usage API and saved usage displays.
Known prices and operator-reconciled charges continue to count toward budgets.

The deterministic production-path regression exercises Executor, Pi, PostgreSQL
accounting and durable delivery with finite/zero budgets, historical unpriced
usage and duplicate execution. Memory and admin self-check regressions cover
zero-dollar settlement. The full suite passed **1,412 tests across 151 files**,
and the final focused memory/self-check run passed all **22 tests**. Biome,
strict TypeScript, build and the 16-case Node startup contract passed with zero
external startup calls. Two browser regressions passed at 1280px and 390px, with
the advanced editor, saved model summary and historical zero-cost Usage records
visually inspected. No dependency or SQL migration was added.

The authorized VPS rollout deployed source `af5171554df3488563af403f47f58d21e30f3986`
in bundle `1794367751621-08425833`, based on the previous production source
`ac7abf1`. That exact release passed **1,482 tests across 158 files** and the
two focused browser scenarios. The pinned Bun 1.3.14 build image also passed all
50 pricing/limits/cost-summary unit tests. Exact-image startup, CPU speech imports,
Code Truth smoke, Compose configuration/readiness, migration rerun and disposable
backup/restore checks passed. All 55 running artifacts and public/loopback assets
verify. Public health and readiness return HTTP 200. All five services are healthy.
The verified pre-cutover backup is `backups/pre-release-1794367751621-08425833.dump`
(165,882 bytes). The protected release directory retains the source, checksums,
quality logs and deployment receipt.

## Member invitation dialog (2026-11-11)

**Groups & Members → Members → New** now opens **Add member** with Telegram
invite instructions and the shared group-link dialog's copyable value layout.
The manual creation fields and Save membership action are removed from New;
existing members retain role, active membership and GitHub editing in **Edit**.
Pending access requests and their approval/rejection actions remain on the page.

Invites retain automatic ten-second refresh, the accessible circular countdown,
one-second copy feedback and 24-hour copied-link validity. Refresh failures keep
the current URL and offer Retry inside the dialog. Initial loading and missing-bot
states keep the layout visible; background refresh preserves copy-button focus.
The remaining Access requests card uses balanced container spacing.

Validation: `bun run check`, `bun run typecheck`, `bun run build` and all **1,462**
deterministic tests passed with disposable PostgreSQL. **89 focused browser
scenarios** passed across invites, member/GitHub editing, groups, shared URL copying
and administration. Desktop (1280px) and mobile (390px) screenshots were inspected
in both themes, with loading, refresh, error, missing-bot and pending-approval
states also reviewed. No live Telegram/GitHub action or deployment was performed.

## Optional native VPS Codex runner (2026-11-11)

Codex runtime selection now includes **Native VPS**, alongside Docker (the default)
and OpenSandbox. The operator-only saved summary/modal retains revision, readiness,
audit and retained-task gates. The native driver runs the installed CLI through
`app-server` in a dedicated non-root Linux service, with explicit host enablement,
private per-task paths and fresh phase environments. No host account cache is
imported. Workspace authentication, current repository grants, continuous task
state, fixed verification, publication reservations and erasure keep their existing
application contracts. Host execution is for trusted repositories: task directories
and clean environments do not provide tenant, filesystem, network or resource
isolation. Container supervisors cannot pass native readiness.

Native process groups persist boot/start identities before execution begins.
Restart inspection does not launch work again, Stop fences reused PIDs, and phase
cleanup waits for tracked group processes to stop. Uncertain process identities
fail closed. The service and Docker-app connection examples are under
`deploy/codex/native*`; automatic VPS release deployment still selects Docker.
See [native setup](codex-runner.md#native-vps-installed-codex-cli).

Local verification includes **90 focused tests** through runtime, supervisor,
HTTP authorization and account contracts, including an actual job entrypoint with
fake installed CLI, local Git patch checks and export. **12 browser tests** pass;
desktop/mobile and both themes were visually inspected for saved/editor,
pending/error and unavailable states. Biome, strict TypeScript, build, Node runtime
contract, Docker supervisor build/image contract and Compose validation pass.
The full PostgreSQL suite recorded **1,460 passes and one unrelated failure** in
the scheduled personality policy assertion (`tests/unit/soul.test.ts`), in an area
already modified before this task. Real VPS service installation, native account
sign-in and a live model/GitHub task remain acceptance checks. No deployment,
account connection or external message was performed.

## Isolated workflow execution context (2026-11-11)

Scheduled and manual run-now invocations now receive a dedicated execution prompt
with the pinned workflow ID/version and saved task/format. Recent setup messages,
conversation summaries, schedule-comparison records and historical attachments
are not automatically included in that model input. Approved instructions and
pinned skills remain subject to application policy. Chat recaps can explicitly
read their frozen, authorized source snapshot through `read_chat_context`, which
marks the result as historical reference. Retention and source revocation still
apply; no additional history, integration access or write authority is granted.

The production factory exposes only read-only application tools for workflow
invocations. A separate check against the persisted workflow marker rejects
management tools before cached-result replay, even when an older published skill
grants those tools or a stale tool reference is invoked. Current integration
authorization checks continue to govern integration tools. This prevents an
invocation from creating/editing another workflow or persisting instructions,
skills, memory or conversation controls in response to setup history.

Deterministic coverage includes private/group setup history and legacy summaries,
explicit recap reads with and without a skill pin, denied legacy grants and
cached management outcomes, plus scheduler → Executor → Pi → Store → delivery
with duplicate ticks/execution and one unchanged workflow. Fake model and
Telegram transports make no live calls. This change remains local pending rollout;
no deployment or live schedule invocation was performed.

Validation passes **1,462 deterministic tests across 153 files**, including 95
focused context/policy/system checks. Biome, strict TypeScript, build and the Node
runtime contract pass, including 16 startup cases with zero external startup
calls. An unrelated native-runtime test failed once in the broad run; its isolated
suite and the complete rerun passed. No dependency or migration was added. Real
model task selection and live Telegram rendering remain pilot checks.

## Conversational Telegram controls deployed (2026-11-11)

Bundle `1794386364054-96360541` deploys production source
`41b179b93d88411437aab6c39cdb86dc45341c62` with main feature `bf644bb978827ed20066f6581d0c1a133eee11fd`.
The existing runtime fixes, configuration, credentials, mounts and database are
preserved. All five services are healthy; protected backup/restore, exact-image
checks, 55 artifact hashes and public readiness verify.
The production source passed 1,496 tests across 159 files;
read-only live Telegram verification confirms all three published command scopes
are empty. Native rendering and real-model intent selection remain acceptance
checks. See [deployment evidence](vps-deployment.md#conversational-telegram-controls-deployed-2026-11-11).

## Owner-only workflow editing (2026-11-11)

The current owner can update an existing schedule through Telegram or the web
panel. The user explicitly extended owner-only definition edits to panel
administrators and deployment operators. Panel Save now rejects another owner's
or an unlinked identity's edit before mutation, including through the shared
proposal service. Authenticated list/detail projections expose `canEdit` only
for the active linked owner; cards/details hide Edit otherwise. Saved details
stay readable, and the owner editor retains modal display separation, pending
locks, version checks and failed drafts. Ownership-denied saves explain the
identity requirement. Existing administrator inspection and lifecycle controls
remain separate from definition editing.

The Telegram path reuses one workflow identity and its history; workspace
owner/admin roles do not bypass its ownership check. Deterministic regressions
cover ordinary members, workspace admins/owners, unlinked panel accounts,
direct API attempts, unchanged state/audit on denial and successful own edits.
UI coverage checks lists/details and retained denied drafts at 1280px and 390px,
with owner restrictions in both themes. This change is local pending rollout;
no deployment, live model call or Telegram message was performed.

Validation passes **1,448 deterministic tests across 152 files** and **35 admin
and workflow browser scenarios**. The final workflow render pass also passes all
18 scenarios. Desktop/mobile owner and non-owner summaries, editors,
loading/empty/read errors, pending saves and retained denied/conflicting drafts
were visually inspected; owner restrictions were inspected in both themes.
Biome, strict TypeScript, build and the Node runtime contract pass, including 16
startup cases with zero external startup calls. No dependency or migration was
added. The panel's workspace authority and its linked editor identity remain
separate, so an authorized operator linked to an ordinary active member can edit
that member's own workflow without borrowing another member's identity.

## Telegram features through ordinary chat (2026-11-11)

The worker removes the previously published default, private-chat and group-chat
command lists instead of publishing new slash-command menus. Cleanup retains
credential-rotation checks, cancellation and Telegram retry backoff. Legacy typed
handlers and platform-generated Start/deep-link payloads remain compatible.

Executor exposes `manage_telegram` for explicit current conversational requests:
repository pickers, personal GitHub/Google connections, task status/cancellation,
workflow management, saved instructions, usage, settings and privacy. The adapter
uses the existing handlers under the workspace transaction, binds the actual
requester and retained message, rejects scheduled/forwarded/unconsumed requests,
and checkpoints tool arguments/results to deduplicate retries. Private account
boundaries, administrator roles and approval/account-confirmation gates remain.
Control messages keep their original Topic. Status/cancellation does not select
the helper run itself; a direct “Please stop” also cancels without a model call.

Help and recovery text use ordinary requests. Members without a selected workspace
receive membership-scoped selection buttons. Administrators can request a native
group-invitation link rather than type the linking command. Telegram supplies its
payload; the existing token, membership and group-administrator checks still apply.
See [chat request examples](../user/commands.md), [UI preference](../design/ui-rules.md#telegram-features-use-ordinary-chat)
and [manual acceptance](../../examples/telegram-chat-controls.md).

Local verification: the full PostgreSQL-backed suite passed **1,442 tests across
152 files**, followed by **214 focused tests across six files** after the direct-stop
change. Follow-up coverage includes ordinary ingress → Executor →
durable picker delivery/callback, account identity/Topic, duplicate/conflicting
calls, revoked/private/admin boundaries, workspace selection and direct stopping.
Biome, strict TypeScript, build and the Node runtime contract pass, including
16 integration-startup cases with zero external startup calls. Tests use fake
models/providers/Telegram transports. The initial implementation made no live account/message action; the subsequently
authorized deployment and read-only menu verification are recorded above. Real-model intent selection and native desktop/mobile menu and
button rendering remain live acceptance checks; deployment of the updated worker
is required to clear a running bot's existing menu.

## Telegram workflow revisions and duplicate repair (2026-11-11)

The Telegram schedule tool now accepts an existing workflow ID and expected
version for explicit revisions. Scoped context supplies owner/version metadata;
the prompt uses in-place updates for requested changes. The service checks
ownership, current chat/Topic, version and permissions, retains one workflow and
its spec history, and cancels queued old work/output in the same transaction.
Paused workflows stay paused. Durable confirmations identify updates and keep
the existing interruption/replay protection.

The reported production duplicate was repaired separately through the existing
workflow lifecycle service: the old text report is deleted, and the Widget report
remains active at 08:00 Asia/Taipei, next due 2026-11-12T00:00:00Z. The general
code correction remains local pending rollout. No Telegram message or live model
call was made. See the [incident and repair evidence](../../postmortem/2026-11-11-workflow-replacement-duplicate.md).

All **1,443 deterministic tests across 152 files** pass. Focused validation passes
all 82 schedule/context/system checks, including the
production Executor/Pi/Store/DeliveryWorker path, repeated execution and scheduler
ticks, old-output cancellation, paused updates and rejected stale, deleted,
other-owner, other-workspace, other-chat/Topic, historical and denied-source
requests without partial changes. Biome, strict TypeScript, build and the Node
runtime contract pass, including 16 startup cases with zero external startup
calls. An initial full run hit the independent plain-Stop control regression;
that suite passed in isolation and the full rerun passed. No dependency or
migration was added.

## Immediate workflow activation deployed (2026-11-11)

Authorized bundle `1794371404708-33447708` deploys source `d1ee70db29d5114764f9027796f03a28f79417d0`
with main commits `776d96c` and `dffb66b`. The preserved production snapshot passed
1,487 tests across 158 files, 29 browser scenarios, all required quality checks
and exact-image startup/Compose/restore checks. All five services are healthy;
55 artifacts and current HTML asset URLs verify; the known Cloudflare bare alias
is recorded separately. Existing
configuration, credentials, mounts and PostgreSQL are preserved. The protected
backup archive verifies. See [deployment evidence](vps-deployment.md#immediate-schedules-and-workflow-owners-deployed-2026-11-11).

## Immediate schedules and owner profiles (2026-11-11)

Explicit Telegram schedule requests now activate immediately, without requester
or administrator approval. The existing `propose_workflow` tool name is retained
for compatibility; its description and required `requestQuote` document the new
behavior. Creation requires a current interactive request, its exact quoted text,
current membership and destination/repository permissions. Old conversation data,
scheduled runs and unconsumed input cannot authorize another schedule.

The tool commits an activation marker with the workflow. Pi stops after that
effect, and Executor publishes one application-owned confirmation in the original
chat/Topic, with recurrence, timezone, destination and upcoming times. Interrupted
execution recovers the committed outcome without another model call or tool
replay. Duplicate tool IDs bind to the same arguments; conflicting replays fail.
Activation content is removed with derived run content and retention. Internal
authorization/version audit records remain; there is no pending human decision.

Workflow list/detail APIs project the same workspace's saved owner name, username
and Telegram ID. Cards reuse the shared identity component and fall back to the
numeric identity when profile fields are unavailable. Panel Save applies exact
edits directly, retaining paused state, version checks and execution ownership.
Workflow proposals no longer appear in the panel approval list. Cards show only
the lifecycle action appropriate to their current state; New remains absent.

Legacy repeated Telegram approval controls report their saved decision without
changing it. Private confirmations preserve the original Topic. Rejected controls
have specific recovery messages and safe workspace/run diagnostics. See the
[VPS investigation](../../postmortem/2026-11-11-workflow-approval-feedback.md): the
reported schedule was active; older logs do not establish the exact later error.

Verification: **1,422 deterministic tests across 151 files**, **29 admin/workflow
browser scenarios**, Biome, strict TypeScript, build and the Node runtime contract
pass, including 16 integration-startup cases with zero external startup calls.
The final focused activation/recovery and agent checks pass. Desktop/mobile
saved summaries, missing profiles, loading/empty states and pending/failed editors
were visually inspected; owner summaries were checked in both themes. Initial
broad checks hit disposable-database setup timeouts; isolated reruns with test-only
storage settings pass. No dependency or migration was added. The initial VPS investigation was
read-only; the subsequently authorized rollout is recorded above.

The isolated upstream commit preparation additionally passed **1,445 tests across
153 files**, lint, strict types, build and the Node runtime contract. Deployment
uses a separately verified snapshot based on the current production source.

## Standard text for private Topic recovery (2026-11-10)

The explicitly opted-in main-chat recovery now uses `sendMessage` with existing
text entities, including links. The user confirmed a plain main-chat diagnostic
visible; this change chooses that transport for recovery without attributing the
native Topic outage to rich formatting. The decision is persisted before sending
and applies to rich intents queued by an older worker. Native Topic routing and
ordinary rich replies keep their existing behavior. See
[the recovery contract](telegram-topic-fallback.md).

All 1,479 deterministic tests, lint, types, build and exact-image runtime/Compose/
restore checks pass. Release `1794305442311-77002991` is deployed. A saved answer's
standard-text main-chat delivery is API-confirmed without rerunning its model;
its user-visible acceptance is pending. The independent plain diagnostic is
user-confirmed visible. Native Topic restoration remains blocked externally.

## Scoped private Topic delivery recovery (2026-11-10)

Ordinary run results/failures can recover from a confirmed Telegram 400
`message thread not found` into the same member's main private chat, after explicit
member consent recorded by the host operator. Default routing stays Topic-bound.
Bot-bound consent and current access are rechecked after worker restart; unknown
sends are never replayed. Delivery receipts preserve the logical Topic and record
the actual send destination. See [operation and boundaries](telegram-topic-fallback.md).

All 1,478 deterministic tests, lint, types, build, offline runtime and exact-image
Compose/restore checks pass. Release `1794301988625-49496411` is deployed; Telegram
accepted the existing saved answer in the opted-in main private chat (HTTP 200),
with its original logical Topic preserved and actual destination recorded. The
original Topic remains rejected; missing upstream input is not recovered.

## Incoming Telegram rich-message text (2026-11-10)

Normalize displayed incoming rich-message content before the webhook/polling
schema strips unknown fields. Private Topic paragraphs, formatted text, edits and
replied-to references use the existing bounded text/entity route. Legacy text and
captions take precedence. Hidden URLs, buttons, widgets and quoted commands or
mentions grant no additional authority. Membership, audience, provenance and
duplicate-update checks remain enforced. Production-composition regressions cover
authenticated rich input through deterministic execution and Topic delivery,
including duplicates and inactive members. Native Telegram confirmation remains
pending; see the [incident record](../../postmortem/2026-11-10-telegram-rich-input.md).

## Proactive Telegram widget selection (2026-11-11)

The default Telegram widgets preset and eligible private-run prompt now direct
the model to choose useful visual comparisons, diagrams, local calculators and
scenario exploration without an explicit widget request. Simple answers and
text-only requests use text; rendering instructions load only after selection.
Current run restrictions, private bot-thread identity and the pinned skill's
tool/guide availability gate the reminder. Existing delivery permissions remain.

Unchanged application-owned original presets receive one new immutable snapshot
on workspace read and persist it on the next change. Updates preserve IDs,
disablement, full catalogs and old run/workflow pins; custom collisions, edited
instructions, imported skills and archived/deleting records are left intact.
See [implementation details](telegram-widgets.md) and the expanded
[manual selection scenarios](../../examples/telegram-widgets.md).

Validation: all **1,417 tests across 151 files** passed with disposable PostgreSQL,
including all 19 focused widget tests, production Store upgrade/restart and
ordinary cost-question ingress/executor coverage. The larger pinned instructions
required more headroom in two compaction fixtures; both still assert initial
compaction and no immediate repeat after a completed batch. Repository-wide
Biome, strict TypeScript, build and the Node runtime contract passed, with 16
startup cases and zero external startup calls. Tests use fake models and Telegram
transports; real-model selection and native rendering remain staging checks. No
deployment or live Telegram/model call was performed.

## GitHub fixes continue the original Telegram coding task (2026-11-01)

Confirmed PR publication now records an installation/repository/PR/branch binding.
With Review Bot requests and fixes enabled, an explicit fix from the original
requester's verified GitHub account appends a deduplicated input revision to the
same durable development task. Codex intake determines its implementation grant;
the existing attempt fences, verification and same-PR publication rules apply.
Read-only comments, other collaborators and unbound historical PRs retain Review
Bot routing. A stopped bound task cannot be revived through GitHub.

GitHub inputs retain their author, full-body fingerprint, fix-policy revision and
expiry separately from Telegram messages. Source reads happen outside workspace
transactions; current membership, fix policy and Review Bot routing ownership are
checked again at execution/publication. Changed, inaccessible or foreign-PR
sources stop work; transient source failures retry the same task without duplicate
execution. Inline replies supply their parent review as reference data. No private
Telegram result or question is automatically posted to GitHub. Status, delivery
and Mini App history retain the original Telegram audience, and source erasure
removes the external inputs with the task. No dependency or SQL migration was added.
Publication also requires the current work phase: a previous revision's grant
cannot publish a new follow-up while its intake is still pending.

The deterministic journey covers Telegram task creation and confirmed publication,
signed GitHub follow-up, executor reconstruction, same-PR update, original-audience
delivery intents, Pi task context and the Mini App history API. It also covers
duplicates, revoked sources/permissions, policy changes during source verification,
routing ownership changes, outages, inline references, fallback routing and erasure.
Validation on an isolated commit snapshot excluding unrelated working changes
passed Biome, strict TypeScript, build, **1,373 tests across 148 files** with
disposable PostgreSQL and a 15-second deadline, including **40 Review Bot
integration tests**. The built Node runtime contract passed all 16 plugin-startup
cases with zero external startup calls. Documentation links and whitespace checks
passed.
Live model interpretation, webhook delivery and native Telegram acceptance remain
pilot checks. See [the repeatable journey](../../examples/cross-channel-coding.md).

## Telegram bot token format errors provide recovery guidance (2026-11-10)

Bot-token format validation now belongs to the credentials field schema, keeping
the `botToken` issue path through the production API error handler. HTTP 400
retains the `invalid_request` code and includes a safe message asking for a token
from `@BotFather`, with a numeric-ID/colon example. The shared web client displays
that message in the Telegram setup form and Manage Telegram bot dialog without
the raw field name. Neither the API nor its error message echoes the submitted
credential. Existing empty/omitted-token retention and the 200-character limit
remain supported; well-formed values still require upstream identity verification.

Production-composition regressions prove malformed values make no Telegram calls,
leave deployment state and credential audit records unchanged, and preserve the
operator permission check. Browser coverage verifies readable messages, retained
drafts, unlocked recovery controls and successful correction in both flows. Their
error states were visually inspected at 1280px and 390px; the saved bot summary
remains unchanged while an invalid replacement is rejected.

Validation: lint, strict TypeScript, build, the Node runtime contract (16 startup
cases, zero external startup calls), all **1,409 deterministic tests across 151
files**, and the focused first-visit browser journey pass. No dependency or SQL
migration was added. This correction is local; it has not been deployed to the VPS.

## Telegram widget tool and bundled preset (2026-11-10)

Added `send_telegram_widget` and the default-enabled, read-only **Telegram widgets**
preset, with a bundled `SKILL.md` and supporting rendering guide. Existing tenants
receive the preset without changing current run pins, disabled records or slug
collisions. The tool stages one self-contained presentation for a private chat or
Topic; only a successful answer atomically publishes its durable delivery.
Groups, schedules, shared widgets, wallet operations and widget-to-bot queries
are outside this implementation. Local controls can explore a chart or estimate.

Delivery rechecks audience, source permissions, bot identity and skill grants;
confirmed Telegram rejections fall back to a useful caption while unknown sends
remain unreplayed. HTML follows existing private Browser encryption and source
erasure. See [implementation and verification](telegram-widgets.md) and
[conversation examples](../../examples/telegram-widgets.md).

Validation: Biome, strict TypeScript, build, skill validation and the Node runtime
contract passed. All 15 focused widget/preset tests and all 13 browser scenarios
passed; desktop/mobile preset, pending/error and local widget example screenshots
were inspected in light/dark themes. The exact Docker image passed its 16-case
startup contract with zero external startup calls, migrations, API health/readiness,
admin HTTP and worker-heartbeat smoke checks; Compose configuration validated.
The final full suite recorded 1,406 passes and one unrelated intermittent Git
index mismatch in `codex-job-command.test.ts`; its four tests passed immediately
in isolation. That file was not changed. Native Telegram desktop/mobile rendering
and real-model widget quality remain staging checks. No production deployment or
live Telegram message was performed.

Commit-only verification based on upstream `a8dba53` excludes unrelated local
edits and passes all **1,438 deterministic tests across 153 files**, Biome,
strict TypeScript, build, the 16-case offline Node runtime contract and all
**13 widget/preset browser scenarios**. The upstream Git fixture correction
also removes the intermittent index mismatch seen in the earlier working-tree run.

## Provider save errors distinguish HTML gateway responses (2026-11-09)

The admin request client now retains the HTTP status when a response cannot be
parsed as JSON. Malformed success responses show an unexpected-response error;
HTML 502/503/504 pages outside provider saves use a temporary RepoDesk server error.
Provider-save gateway errors now identify the model fetch and suggest checking
the API base URL and network access from the RepoDesk server. JSON discovery
failures use the same recovery guidance; API-key rejection keeps its specific text.
This wording follows the user's subsequent request to improve the dialog error.
Provider New/Edit dialogs retain drafts, unlock their controls after failure and
keep explicit retry behavior. Session expiry and request cancellation retain
their existing behavior.

Malformed upstream model JSON now produces `model_discovery_invalid`, and runtime
logs preserve allowlisted discovery codes without response bodies or credentials.
Production-composition regressions cover HTML model responses, safe JSON errors,
operator-owned state preservation and sanitized diagnostic codes. The model-list
Bearer header, trailing-slash normalization and optional anonymous New API pricing
remain unchanged and match the current official endpoint documentation.

Validation: lint, strict TypeScript, the production build, the Node runtime
contract and all 1,424 deterministic tests passed with disposable PostgreSQL.
All 35 provider/session-expiry browser scenarios passed, including readable
gateway/discovery errors, distinct key rejection and retained drafts on retry.
Saved summaries and New/Edit pending/error states were inspected at 1280px
and 390px, including mobile scrolling to Save/Cancel and successful draft recovery.

VPS follow-up reproduced Node `UND_ERR_CONNECT_TIMEOUT` from the running app
container with the user-supplied key, before an HTTP response. The host also
could not reach the provider's agreed DNS address, 114.55.242.113, on ports 80/443,
while GitHub and Cloudflare connectivity worked. App health/readiness remained
successful, with zero container restarts. Local authenticated discovery through
the workstation proxy returned 200 and 14 models. A provider filtering/routing
cause remains unconfirmed; a reachable endpoint or approved proxy is needed.
The VPS outbound IPv4 address was verified as 169.58.58.71. Follow-up validation
passed 21 focused metadata/provider tests (including connect-timeout New/Edit
failures), lint, strict types and the build.
See the [incident record](../../postmortem/2026-11-09-model-provider-html-gateway.md).
The subsequent operator-authorized deployment installed bundle
`1794210552528-53347667` from production-based snapshot `44a76df`. It preserves
existing production fixes and runtime dependencies. All 1,432 deterministic tests,
35 browser scenarios, exact-image startup and disposable Compose/restore checks
passed; the protected backup and 51 deployed artifacts verified. Services are
healthy and configuration, credentials and persistent mounts are preserved.
See the [deployment record](vps-deployment.md#provider-error-dialog-deployment-2026-11-09).
No network settings changed, and no model inference, account connection or manual
Telegram send was performed.

## Scheduled workflows omit web creation (2026-11-05)

Removed the Add workflow action, creation dialog and creation-only state from
Scheduled workflows. Existing saved summaries, details, modal editing, approvals
and lifecycle controls remain available. New schedules can still be proposed
through Telegram or the API. The heading has no empty action wrapper.

Validation: lint, strict TypeScript, the production build and all 1,392 deterministic
tests passed with disposable PostgreSQL. All 25 workflow and admin browser scenarios
passed. Desktop (1280px) and mobile (390px) screenshots
were inspected for populated, loading, empty and failed lists, plus editing,
pending saves and retained drafts after save failures.

## Browser thread recovery and stable worker readiness deployed (2026-11-05)

Release `41965848447-1`, source `726a45ab26885f17bd0236c967a87461f820f0f3`,
is verified on the VPS. Browser expiry feedback and authenticated retries retain
the original task while requiring fresh decisions. An independent, serialized
five-second worker heartbeat prevents slow maintenance from falsely marking the
worker unavailable; shutdown drains the heartbeat and removes its record.
The new production-composition readiness regression fails before the correction
and passes afterward, including unavailable readiness after shutdown.

Lint, strict types, build, all 1,431 deterministic tests across 154 files and the
Node runtime contract pass. Exact-image startup reports 16 cases with zero
external startup calls. Compose, CPU speech, offline Code Truth, migration and
backup/restore checks pass. All 51 deployed artifacts match, app/worker/runner and
Code Truth are healthy, and eight post-cutover samples retain ready status with
heartbeat age 2.61–4.51 seconds. Configuration, secrets and persistent state are
preserved. No dependency or SQL migration was added. See the
[incident and rollout evidence](../../postmortem/2026-11-05-browser-approval-expiry.md).

## Browser status and continuation retain the original task (2026-11-04)

Short private status/continue controls use current task state, and concurrent
Browser observers cannot acquire, navigate, refill or create another approval in
the same Topic. Explicit continuation of expired Pi work retains the original
run and transcript with current authorization and fresh decisions. Wait notices
name their kind, safe website and operation; terminal Browser waits get a durable
explanation. Status delivery refreshes its facts and obsolete notices are fenced.
Confirmed-safe transport retries refresh both status text and the Browser link;
continuation checkpoints retain the current goal and the attributed human input.
The final send check durably refreshes requested replies after task transitions
and cancels them after revocation, with attempt and audience ownership preserved.

Denied-origin recovery preserves the session and unavailable receipts without
replaying effects. Download status requires a saved nonempty file with a matching
size; partial/oversized copies are removed. Three incident regressions fail on
the previous `main`; production-composition, scope and real-DOM/file cases cover
the correction. See [implementation and release limits](browser.md#paused-task-coordination-and-recovery-2026-11-04)
and the [incident](../../postmortem/2026-11-04-browser-task-contention.md).
No VPS change, Telegram message or historical task replay was performed.

Validation passes lint, strict TypeScript, build, all 1,423 deterministic tests
across 151 files, the 16-case Node startup contract with zero external startup
calls, and 17 focused browser scenarios including desktop/mobile states and
native recovery/download cases. Code Truth catalog regeneration and its service
smoke pass without a catalog diff. No dependency or SQL migration was added.
Native Telegram rendering, the exact packaged headed-host smoke and coordinated
VPS deployment remain release checks.

## Browser approvals confirm continuation in Telegram (2026-11-04)

Successful Browser approvals and secure-input completion queue one short Telegram
confirmation in the originating user's chat/Topic when the task can continue.
Pi, authorized file plugins and Codex retain their existing task and context.
The confirmation is atomic with the saved continuation and deduplicated by request;
delivery rechecks authorization and suppresses stale notices after another wait,
completion or cancellation. Failed/uncertain Browser operations do not claim
success. See [Browser implementation](browser.md#telegram-continuation-confirmation-2026-11-04).

Lint, strict TypeScript, build, the Node runtime contract and all 1,392 deterministic
tests across 149 files pass with disposable PostgreSQL and a 15-second deadline.
The 21 focused Browser integration tests pass. No dependency or SQL migration was
added. Production deployment and native Telegram desktop/mobile rendering remain
unverified for this change.

## Browser chat repair on VPS (2026-11-02)

Release `41406054824-1` deploys the confirmed YouTube redirect-consent correction,
partitioned-cookie compatibility and cancellable Code Truth initialization wait.
The original public URL reports its missing consent origin while retaining the
session; a synthetic grant then permits navigation/read. Current-authority source
reading of street-polls succeeds. The historical Telegram run and its website
grants were not rewritten or replayed.

The release snapshot passes 1,380 tests; the isolated main repair passes 1,383,
with lint/types/build and the 16-case offline Node startup contract. Exact VPS
images, native redirect/cookie/routine-action/submission gates, public assets,
backup and existing API/worker Browser connections pass. Real website consent and
cookie choices remain member decisions. See [deployment evidence](vps-deployment.md)
and the [incident](../../postmortem/2026-11-02-browser-partitioned-cookie.md).

## Ordinary assistant runs have no total execution deadline (2026-11-02)

The 300-second executor deadline and `RUN_TIMEOUT_SECONDS` setting are removed;
older environment values are ignored. Queue wakeups are acknowledged before
execution, so pg-boss dispatch expiry no longer bounds assistant runtime. Three
local execution slots, renewable fenced leases, cancellation, authorization,
spending budgets and shutdown interruption remain. The durable outbox recovers
acknowledged wakeups after a crash; uncertain provider attempts stop for
reconciliation. Historical terminal runs are not automatically retried.

Deterministic regressions cover long analysis, duplicate dispatch, live leases,
acknowledgement/claim crashes, unknown provider usage, concurrency, cancellation,
revocation and shutdown through the production dispatch/Executor composition.
Biome, strict TypeScript, build and **1,352 tests across 144 files** passed with
disposable PostgreSQL and a 15-second test deadline. All seven new dispatch/run
regressions passed. The built Node runtime and exact Docker image passed all 16
plugin-startup cases with zero external startup calls. Compose configuration,
image migrations, HTTP health/readiness/admin checks, worker heartbeat and clean
app/worker shutdown passed. The authorized VPS rollout used isolated snapshot
`14d28d0` on the previous production source, with 1,354 passing tests across 147
files. Bundle `1793607782072-26985359` passed backup, checkpoint, exact-image,
51-artifact and public HTTP verification; existing Browser code and persistent
state are preserved. Historical failed runs were not replayed. See the
[incident](../../postmortem/2026-11-02-assistant-run-timeout.md).

## Remembered Browser websites and Pi-led execution (2026-11-01)

Site consent now persists per exact HTTP(S) origin in the encrypted member/workspace
profile, independently of tasks and temporary control leases. The member page
labels consent **Allow website**, shows **Allowed websites** as saved summaries,
and supports revocation. Approval saves immediately; closing and service
reconstruction retain the choice. Revocation atomically removes consent, cancels
pending re-grants and fences current work. Legacy temporary grants and already
approved legacy requests retain their old scope/expiry. Membership, consumer/plugin
authorization, configuration generation and profile epochs remain current checks.

Pi's conversation and tool guidance keep website work in the originating run.
Host inspection allows ordinary fills, native link navigation and focus keys on
remembered sites. External effects retain explicit page-bound approval; buttons,
Enter, pointer clicks and uncertain controls conservatively wait. Link navigation
bypasses unreviewed page click handlers. Auto-saving fields require the explicit
external-effect flag; arbitrary application behavior cannot be inferred from DOM
inspection alone. Codex can still use Browser inside authorized coding work.

Validation in the full development workspace: lint, strict TypeScript, build and
the Node runtime contract pass,
including 16 startup cases with zero external calls. **1,378 deterministic tests
across 148 files** pass on disposable PostgreSQL with the default deadline.
**15 browser scenarios** pass: 12 desktop/mobile UI journeys and three real-DOM
interaction tests. Saved/empty/loading, pending/error revocation and both themes
were visually inspected. The bundled Code Truth catalog was regenerated without
a content diff and its service smoke passed. The current native package also
passes the real headed-host smoke, including automatic routine operations and
blocked unapproved submission, on the previously provisioned test runtime (the
fresh Debian download stalled). This consent follow-up adds no dependency or SQL
migration beyond the Browser baseline below. The coordinated application/native protocol is deployed; the latest repair is
`41406054824-1`, as recorded above. Live Telegram/model/site-account acceptance
remains separate from synthetic deployment probes. See [implementation details](browser.md).

Commit-only validation on `main` excludes unrelated working changes and passes
1,363 deterministic tests, lint, strict types, build, 17 Browser/catalog scenarios
and the offline Node 24 application-image runtime contract. The source commit
includes the Browser baseline needed on `main`; no production deployment was run.
