import { telegramWidgetSpec } from "../../src/skills/telegram-widgets.ts";

/** Original November 10 preset, before proactive presentation guidance. */
export function originalTelegramWidgetSpec() {
  return {
    ...telegramWidgetSpec(),
    description:
      "Create interactive charts, comparisons and calculators inside private Telegram messages.",
    body: "Read [the rendering guide](references/rendering.md) with load_skill and this skill's id before creating a widget. Follow its limits and example; send HTML and a useful caption with send_telegram_widget.",
  };
}

/** November 11 preset, before scheduled private widgets. */
export function proactiveTelegramWidgetSpec() {
  const spec = telegramWidgetSpec();
  return {
    ...spec,
    description:
      "Proactively create interactive charts, comparisons, diagrams and calculators when they make a private Telegram answer easier to understand. No explicit widget request is needed.",
    body: 'Proactively use a widget when visual comparison, interactive calculations, diagrams or exploring scenarios makes the answer materially easier to understand. The user does not need to say "widget", "interactive" or "chart". Decide from the request and conversation, without asking permission to choose this presentation.\n\nFor example, "Compare these three plans" can benefit from a visual comparison, and "How does the cost change if we double the team?" can benefit from a local calculator. Use supplied or verified facts and label assumptions. Use text for simple facts, brief explanations, acknowledgements and status updates. Honor requests for text only. Widgets are available only in ordinary private conversations, including private Topics; groups and scheduled answers use text.\n\nAfter deciding a widget helps, read [the rendering guide](references/rendering.md) with load_skill and this skill\'s id before creating it. Follow its limits and example; send HTML and a useful caption with send_telegram_widget. Keep the ordinary text reply useful independently. Controls change only the local preview and must not promise remote actions or saved changes.',
  };
}

/** November 12 preset, before the visual design guideline update. */
export function scheduledTelegramWidgetSpec() {
  const spec = proactiveTelegramWidgetSpec();
  return {
    ...spec,
    body: spec.body.replace(
      "Widgets are available only in ordinary private conversations, including private Topics; groups and scheduled answers use text.",
      "Widgets are available in private conversations and scheduled private answers, including private Topics; groups use text.",
    ),
  };
}

/** November 24 preset, before structured cards. */
export function visualTelegramWidgetSpec() {
  const spec = scheduledTelegramWidgetSpec();
  return {
    ...spec,
    body: spec.body.replace(
      "Follow its limits and example;",
      "Follow its limits, visual design guideline and example;",
    ),
  };
}

export const forecast = {
  card: {
    title: "杭州 · 今日天气",
    context: "12 月 30 日",
    value: "4–14 °C",
    detail: "多云转小雨",
    weather: "rain" as const,
    rows: [
      { label: "风力", value: "<3 级" },
      { label: "夜间", value: "有小雨，记得带伞" },
      { label: "早晚", value: "偏冷，穿件厚外套" },
    ],
  },
  caption:
    "杭州今天 4–14 °C，多云转小雨，风力 <3 级。早晚偏冷，出门带伞。\nhttps://www.weather.com.cn/weather/101210101.shtml",
};
