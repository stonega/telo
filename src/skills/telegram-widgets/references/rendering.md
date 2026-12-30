# Telegram widget rendering

Verified against Bot API 10.4, November 9, 2026:
- https://core.telegram.org/bots/widgets
- https://core.telegram.org/bots/api#sendwidget

## Choose a card or custom HTML

Default to static information cards. Put all important values in the first view,
including totals, alternatives and changes over time. Skip controls, scripts,
collapsible details and preview notices unless the user explicitly requests
interaction. A request to compare two costs needs both totals on screen.

For a snapshot or short comparison, send a card directly. The application handles layout,
theme, text escaping and optional forecast artwork. Use short labels, up to
four rows and verified facts. Omit missing data unless the user asked for it.
Example using supplied sample data

```json
{
  "card": {
    "title": "Hangzhou",
    "context": "Dec 30",
    "value": "4–14 °C",
    "detail": "Cloudy, light rain tonight",
    "weather": "rain",
    "rows": [
      { "label": "Wind", "value": "Below force 3" },
      { "label": "Going out", "value": "Bring an umbrella" }
    ]
  },
  "caption": "Hangzhou, Dec 30 · 4–14 °C with light rain tonight and wind below force 3. Bring an umbrella."
}
```

Use exactly one of card or html. For either option, put the essential facts,
advice and source links in a short plain-text caption. Return that same text
as the final answer. Leave out preparation and delivery commentary. Short
answers travel with the widget. Use separate long-form text only when needed.

## Runtime and limits for custom HTML

Pass html and caption to send_telegram_widget; width and height are optional.
Omit both dimensions for responsive width and content height. The application
binds the destination, Topic, reply and bot, with allow_queries:false,
is_shared:false and protect_content:true. No secrets or credentials belong in
HTML, links or state. Never paste executable HTML/JS from untrusted sources.
Use supplied or verified facts, label assumptions and snapshots, and escape
source text before embedding it in HTML or JavaScript. Include essential facts
and citations in the caption or final reply. Keep ordinary replies conversational.
Never draw controls promising remote refresh, backend actions or saved changes.

Use inline CSS and JavaScript only. There is no network, external library,
external font, browser storage, iframe or keyboard. TelegramWidget is injected
by Telegram; never load a bridge script. No request(), wallet or bot actions.
Use DOM buttons, inline SVG, canvas, tables, details and summary. Inputs,
selects, textareas, progress/meter, dialog, audio/video, SVG foreignObject,
SVG clipPath/masks and external scripts are unsupported. Use +/- or preset
buttons for calculations instead of inputs. JavaScript is a restricted profile,
not a complete browser. Prefer simple DOM methods and click handlers.

HTML must be 1–32768 UTF-8 bytes, without NUL, and at most 4096 bytes after
zlib level-9 compression. Repeated markup compresses well; random data and
embedded raster images do not. The tool validates sizes locally; Telegram's
compressor can differ slightly near the limit. Simplify if widget_too_large.
The caption is required, plain text, at most 1024 characters. A confirmed
Telegram rejection falls back to text; an uncertain send is not retried.
You may revise the staged widget with a new tool call before finishing. Only the
latest presentation publishes. New user input makes the previous presentation
stale: stage a revision for the latest message if it still needs a widget.

## Visual design guideline

Keep cards easy to read in one glance. Apply these rules to custom visuals.

1. **Clear visual hierarchy:**
   - **Header:** Pair a short muted eyebrow (`11px`, uppercase, `letter-spacing: .05em`,
     `--tg-theme-hint-color`) and concise title (`15px–16px`, `font-weight: 600`) with
     an optional right-aligned context pill (unit, timeframe, or snapshot label).
   - **Focal visual:** Lead with one clear centerpiece — a hero KPI panel (`24px–28px`,
     `font-weight: 700`), a clean inline SVG chart, proportional bar rows, or a compact
     comparison grid/table.
   - **Evidence and detail** Use short labeled rows, an as-of time, units
     and any important qualification. Keep sources accessible in the caption.
2. **Use the bubble as the outer surface**
   - Telegram's chat bubble is already the outer card. Leave `body` background
     transparent and default margins intact; never wrap the whole widget in an extra
     bordered/shadowed box.
   - Use `--tg-theme-secondary-bg-color` (`rgba(128,128,128,.09)` fallback) for *inner*
     inset surfaces (KPI panel, metric tiles, segmented-control track, table header)
     with `border-radius: 10px–12px` and subtle `1px solid var(--tg-theme-section-separator-color, rgba(128,128,128,.2))` hairlines.
   - Do not add decorative accent stripes, gradient edge bars, heavy drop shadows,
     glowing borders, or cluttered emoji bullets.
3. **Theme tokens & accessible color:**
   - Derive all UI chrome from Telegram's live CSS variables with safe fallbacks so
     light and dark themes switch cleanly:
     - Text: `--tg-theme-text-color`, `--tg-theme-subtitle-text-color`, `--tg-theme-hint-color`
     - Surfaces & dividers: `--tg-theme-secondary-bg-color`, `--tg-theme-section-bg-color`, `--tg-theme-section-separator-color`
     - Actions & emphasis: `--tg-theme-button-color`, `--tg-theme-button-text-color`, `--tg-theme-accent-text-color`, `--tg-theme-destructive-text-color`
   - For multi-series charts or stacked bars, pick 2–4 distinct, balanced hues that
     remain legible on both light and dark surfaces (e.g. `#3b82f6`, `#10b981`,
     `#f59e0b`, `#8b5cf6`) and always pair color with direct text labels and values.
4. **Typography & tabular numbers:**
   - Use `system-ui, -apple-system, sans-serif` (`ui-monospace, monospace` only for
     IDs or code snippets).
   - Apply `font-variant-numeric: tabular-nums` to KPIs, currency amounts, counts,
     percentages, and table columns so numbers align and stay steady during updates.
   - Set `box-sizing: border-box` and `min-width: 0` on flex/grid children so labels
     never overflow at `320px`.
5. **Match the pattern to the answer:**
   - **Estimates** Show the assumptions, quantities, unit price and total. For a what-if question show both scenarios and the difference.
   - **Comparisons** Use a compact grid or aligned rows. Label each option, period and unit directly. Show both monthly and annual costs together when relevant.
   - **Charts & breakdowns:** Horizontal bar rows (label + value on the top line, `6px–8px` rounded bar track below) or crisp inline SVG sparkline/bar/donut chart with direct value labels (no hover-only tooltips).
   - **Diagrams & flows:** Clean inline SVG nodes (`rx="10"`, `--tg-theme-secondary-bg-color` fill, hairline stroke) connected by crisp arrows and `12px–13px` labels.

## Observable design checks

- Render the first state synchronously. At 320px bubble width, stay comfortably
  below 560px high (Telegram clips at 600px); no internal scrolling or fullscreen.
  Test the same layout at 430px. Use %, flex/grid, em, and system fonts. No vh.
- Use --tg-theme-text-color, --tg-theme-hint-color, --tg-theme-button-color,
  --tg-theme-button-text-color, --tg-theme-secondary-bg-color and
  --tg-theme-section-separator-color, without a fixed page background. Telegram
  updates these variables with the chat theme.
- Leave body defaults intact for native padding. A caption below the widget
  keeps the timestamp off its controls. Do not create an extra nested card.
- Use clear text labels and comfortably sized tap targets. Do not rely on
  hover, keyboard input, vertical dragging or accessibility semantics: essential
  meaning must also appear in text. Respect prefers-reduced-motion.
- Empty data must show a useful message. Invalid/nonfinite calculations must
  show a readable error and allow recovery. Label local changes as previews;
  they are not persisted and may reset when the widget leaves the screen.

## Static breakdown example

Use a common baseline and label each value. Here the longest bar represents
12 checks and the other bars scale proportionally. Everything is visible on load.

```html
<style>
body{font:14px/1.4 system-ui,sans-serif;color:var(--tg-theme-text-color,#17212b);font-variant-numeric:tabular-nums}
.line{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.total{font-weight:700;font-size:25px}
.scope{color:var(--tg-theme-subtitle-text-color,#778899);font-size:13px}
.item{margin-top:12px}
.track{height:7px;margin-top:5px;border-radius:6px;background:var(--tg-theme-secondary-bg-color,rgba(128,128,128,.12))}
.bar{height:100%;border-radius:6px;background:var(--tg-theme-button-color,#3390ec)}
</style>
<div class="line"><b class="total">24 checks</b><span class="scope">Last 24 hours</span></div>
<div class="item">
  <div class="line">API<b>12</b></div>
  <div class="track"><div class="bar" style="width:100%"></div></div>
</div>
<div class="item">
  <div class="line">Web<b>8</b></div>
  <div class="track"><div class="bar" style="width:66.67%"></div></div>
</div>
<div class="item">
  <div class="line">Worker<b>4</b></div>
  <div class="track"><div class="bar" style="width:33.33%"></div></div>
</div>
```

Caption example — “The API accounted for 12 of 24 checks in the last day.
Web had 8 and Worker had 4.”

## Only when the user asks for interaction

Use this section for an explicit request such as “Let me adjust the seat count.”
Keep the initial result complete. Place controls beneath it and explain that
changes only affect the local preview.

### Controls for a requested interactive preview

   - Never leave `<button>` with raw browser borders. Style buttons explicitly with
     `font: inherit`, `font-weight: 600`, `border-radius: 10px`, `min-height: 44px`,
     and subtle `:active` feedback (disabled under `prefers-reduced-motion: reduce`).
   - Differentiate control roles:
     - **Primary / active:** `--tg-theme-button-color` background with `--tg-theme-button-text-color` text and `border: 0`.
     - **Secondary / stepper:** `--tg-theme-secondary-bg-color` background with `--tg-theme-text-color` text and a `1px` hairline border.
     - **Segmented tabs / preset chips:** Equal-width buttons inside a compact `3px`-padded `--tg-theme-secondary-bg-color` track (`min-height: 36px` inside a `44px` total row or `44px` standalone) with the active choice highlighted in `--tg-theme-button-color` and `aria-pressed="true"`.
     - **Disabled bounds:** Set `disabled` and `opacity: .4` when a stepper reaches its min/max.
### Small local calculation example

Adapt this pattern to the request; do not invent data or silently change currencies.
All controls adjust a local estimate and make no bot/backend calls.

```html
<style>
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,sans-serif;color:var(--tg-theme-text-color);line-height:1.35}
.w{display:grid;gap:10px}
.hd{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.ey{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--tg-theme-hint-color)}
h3{margin:2px 0 0;font-size:16px;font-weight:600}
.pill{font-size:12px;font-weight:600;padding:3px 8px;border-radius:999px;background:var(--tg-theme-secondary-bg-color,rgba(128,128,128,.12));color:var(--tg-theme-subtitle-text-color,var(--tg-theme-hint-color));white-space:nowrap}
.kpi{padding:12px 14px;border-radius:12px;background:var(--tg-theme-secondary-bg-color,rgba(128,128,128,.09));border:1px solid var(--tg-theme-section-separator-color,rgba(128,128,128,.2));display:grid;gap:6px}
.amt{display:flex;align-items:baseline;gap:6px;font-variant-numeric:tabular-nums}
.amt strong{font-size:26px;font-weight:700;line-height:1.1}
.amt span{font-size:13px;color:var(--tg-theme-hint-color)}
.sub{margin:0;font-size:13px;color:var(--tg-theme-subtitle-text-color,var(--tg-theme-hint-color));font-variant-numeric:tabular-nums}
.track{height:6px;border-radius:999px;background:var(--tg-theme-section-separator-color,rgba(128,128,128,.22));overflow:hidden;margin-top:2px}
.fill{height:100%;border-radius:999px;background:var(--tg-theme-button-color,#3390ec);transition:width .18s ease}
.seg{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:3px;border-radius:10px;background:var(--tg-theme-secondary-bg-color,rgba(128,128,128,.1))}
.seg button{min-height:38px;border:0;border-radius:8px;background:transparent;color:var(--tg-theme-text-color);font:600 13px/1 system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;cursor:pointer}
.seg button[aria-pressed="true"]{background:var(--tg-theme-button-color,#3390ec);color:var(--tg-theme-button-text-color,#fff)}
.ctl{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ctl button{min-height:44px;border-radius:10px;font:600 14px/1 system-ui,-apple-system,sans-serif;cursor:pointer;padding:0 12px}
.sec{background:var(--tg-theme-secondary-bg-color,rgba(128,128,128,.12));color:var(--tg-theme-text-color);border:1px solid var(--tg-theme-section-separator-color,rgba(128,128,128,.22))}
.pri{background:var(--tg-theme-button-color,#3390ec);color:var(--tg-theme-button-text-color,#fff);border:0}
button:active:not(:disabled){transform:scale(.98);opacity:.88}
button:disabled{opacity:.4;cursor:default}
.hint{margin:0;font-size:12px;color:var(--tg-theme-hint-color)}
@media (prefers-reduced-motion:reduce){.fill{transition:none}button:active:not(:disabled){transform:none}}
</style>
<div class="w">
  <div class="hd">
    <div><div class="ey">Local estimate</div><h3>Monthly seat cost</h3></div>
    <span class="pill">USD 10 / seat</span>
  </div>
  <div class="kpi">
    <div class="amt"><strong id="total">USD 30</strong><span>/ mo</span></div>
    <p class="sub" id="value">3 seats × USD 10 = USD 30</p>
    <div class="track" aria-hidden="true"><div class="fill" id="bar" style="width:15%"></div></div>
  </div>
  <div class="seg" role="group" aria-label="Seat presets">
    <button type="button" data-n="1">1</button>
    <button type="button" data-n="3" aria-pressed="true">3</button>
    <button type="button" data-n="6">6</button>
    <button type="button" data-n="10">10</button>
  </div>
  <div class="ctl">
    <button type="button" class="sec" id="less">− seat</button>
    <button type="button" class="pri" id="more">+ seat</button>
  </div>
  <p class="hint">Preview only. Nothing is saved.</p>
</div>
<script>
let seats=3;const rate=10,max=20;
const total=document.getElementById('total'),val=document.getElementById('value'),bar=document.getElementById('bar'),less=document.getElementById('less'),more=document.getElementById('more'),chips=document.querySelectorAll('[data-n]');
function draw(){
  const sum=seats*rate;
  total.textContent='USD '+sum;
  val.textContent=seats+(seats===1?' seat':' seats')+' × USD '+rate+' = USD '+sum;
  bar.style.width=Math.min(100,Math.round((seats/max)*100))+'%';
  less.disabled=seats<=1;
  more.disabled=seats>=100;
  chips.forEach(function(b){b.setAttribute('aria-pressed',String(Number(b.dataset.n)===seats))});
}
less.onclick=function(){seats=Math.max(1,seats-1);draw()};
more.onclick=function(){seats=Math.min(100,seats+1);draw()};
chips.forEach(function(b){b.onclick=function(){seats=Number(b.dataset.n);draw()}});
draw();
</script>
```

Caption: “Local estimate: 3 seats at USD 10 each totals USD 30/mo. Buttons preview
different seat counts; no purchase or saved change.”

A desktop browser can check layout and clicks with stand-in theme variables,
but does not emulate Telegram's restricted renderer. Native Telegram desktop
and mobile clients remain the final compatibility check.
