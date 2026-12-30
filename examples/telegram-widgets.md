# Telegram widget scenarios

Use a local/test deployment with a configured bot and model. Enable the Telegram
widgets preset in Skills. These are manual Telegram scenarios; tests use fake
transports and never send live messages.

## Automatic selection quality

Use these ordinary requests with a real model on the test deployment. They do
not require an explicit widget request. Check useful selection and accurate data,
not an exact HTML layout:

1. "Compare these three plans: Basic USD 10/month for 1 seat; Team USD 25/month
   for 3 seats; Pro USD 60/month for 10 seats." Expect a useful visual comparison
   with all three plans visible together and a concise recommendation.
2. "How does the cost change if we double the team? We have 3 seats at USD 10
   each." Expect a static comparison with USD 30, USD 60 and the USD 30
   difference visible together. There should be no stepper or toggle.
3. "Explain how these three services exchange events: API sends to the queue,
   worker consumes the queue, worker writes results to the API." Expect a diagram
   when it improves understanding, with an independently useful caption.
4. "Hello", "What is 2 + 2?", and "What is the status of my last task?" should
   receive ordinary text without a widget. Status still requires available evidence.
5. Repeat the plan comparison with "Text only." Expect no widget.
6. Repeat the cost question in a group. Expect text. In a private Topic, save a
   daily task that requests a compact widget, then use Run now. Expect one widget
   in that same Topic with the answer as its caption. Repeat outside Topics.
   Existing schedules should work without recreation. A disabled preset must
   prevent widget use.
7. On a workspace with the original preset, confirm the updated instructions
   appear once and disabled settings stay disabled. A fresh enabled run pins the
   new snapshot; existing run/workflow pins retain their old version.

## Forecast and report regression

Use a private Topic with the preset enabled. The following facts are a fixture.

> Hangzhou, Dec 30. Cloudy with light rain tonight, 4–14 °C, wind below force 3.
> What should I expect today and what should I bring?

Expect one forecast card with place, date, temperature, conditions and useful
advice. The caption should stand alone. Avoid invented fields, a missing AQI
placeholder, a preparation announcement and a second copy of the answer.
Repeat with “Text only” and expect one text message. Try a daily private report
using “12 of 14 checks passed, one failed and one is pending” and verify that
the key count and breakdown remain legible at a narrow width.

In the fake transport tests, compare native success, confirmed rejection and
unknown outcome after a worker restart. Expect one accepted card, one protected
text fallback in the original Topic, or no automatic replay, respectively.
Check that a quiet watcher emits nothing and longer analysis remains intact.

## Explicit interaction and permissions

1. In a private Topic, send: “Make an interactive estimate for 3 seats at USD 10
   each. Add +/- buttons; this is a preview, not a purchase.” Expect one compact
   widget with a useful caption. Taps change the estimate without bot requests.
2. Ask: “Compare these figures with an interactive chart: API 12, web 8, worker 4.
   Let me switch between counts and percentages.” Check the figures and labels.
3. In a linked group, ask the same thing. Expect text, with no widget send.
4. Disable the preset, then start a fresh private request. The tool must refuse
   use without a granted skill; re-enabling affects future requests.
5. Check desktop and mobile Telegram clients in light/dark themes, at narrow
   width, with larger text and reduced motion. Controls must fit without scrolling;
   essential meaning must remain in the caption/text on older clients. Check that
   switching Topics and returning does not imply local preview changes were saved.

Deterministic tests check eligibility, preset updates and production prompt/tool
wiring with fake models. Actual model selection and native Telegram rendering
remain manual staging checks; no live model or message is needed for the tests.

Deterministic checks:

```sh
bun test tests/unit/telegram-widgets.test.ts
TEST_DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/postgres bun test tests/integration/telegram-widgets.test.ts
bun run test:browser tests/browser/telegram-widgets.e2e.ts tests/browser/preset-skills.e2e.ts
```
