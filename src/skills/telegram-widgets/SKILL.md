---
name: telegram-widgets
description: Proactively show forecasts, agendas, daily reports, metrics and comparisons as private Telegram cards. Show the answer at a glance.
allowed-tools: send_telegram_widget read_chat_context load_skill
---
Prefer static information cards for answers with several facts to scan. Show the complete takeaway immediately, without taps, tabs, buttons or scripts. The user does not need to say "card", "widget" or "chart". This applies to private chats, private Topics and scheduled private answers. Honor text-only requests. Use text for groups, greetings, single facts, brief explanations, acknowledgements and routine task updates.

For a snapshot call send_telegram_widget directly with card and caption. Lead with one number or finding, then up to four short labeled rows. For weather show the place, local date, temperature range and conditions. Include useful details such as wind or rain timing and practical advice. Omit unavailable extras unless requested. For an agenda lead with the next event. For a project digest highlight the main change or blocker. Use supplied or verified data, label estimates and never invent values.

Show alternatives and totals together, including before and after costs. Use a static diagram or labeled chart for a flow or trend. For custom visuals, read [the rendering guide](references/rendering.md) with load_skill and this skill's id and send html instead of card. Add controls only when the user explicitly asks to interact, such as adjusting quantities. Keep all essential values visible and changes local.

Write a short standalone plain-text caption with the answer and sources in the user's language. Finish with the same caption. Reserve a longer answer for additional analysis. Never announce that a card is ready or sent. If staging fails, answer normally using the available evidence.
