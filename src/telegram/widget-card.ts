import { Type } from "typebox";
import { z } from "zod";

const weather = ["sun", "cloud", "rain", "snow", "storm"] as const;
const field = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => Array.from(value).every((c) => c.charCodeAt(0) >= 32));
export const cardSchema = z.strictObject({
  title: field(32),
  context: field(20).optional(),
  value: field(18),
  detail: field(40).optional(),
  weather: z.enum(weather).optional(),
  rows: z
    .array(z.strictObject({ label: field(14), value: field(28) }))
    .max(4)
    .optional(),
});

const text = (maxLength: number) => Type.String({ minLength: 1, maxLength });
export const cardParameters = Type.Object(
  {
    title: text(32),
    context: Type.Optional(text(20)),
    value: text(18),
    detail: Type.Optional(text(40)),
    weather: Type.Optional(
      Type.Union(weather.map((kind) => Type.Literal(kind))),
    ),
    rows: Type.Optional(
      Type.Array(
        Type.Object(
          {
            label: text(14),
            value: text(28),
          },
          { additionalProperties: false },
        ),
        { maxItems: 4 },
      ),
    ),
  },
  {
    additionalProperties: false,
    description:
      "Compact snapshot. Short title, optional date or scope, one headline value with units, optional detail and up to four facts. Use weather only for a forecast icon.",
  },
);

type Card = z.infer<typeof cardSchema>;

// Only fixed geometry and colors enter attributes. All model values are text nodes.
const cloud =
  '<path fill="#b5cee6" d="M17 43a11 11 0 0 1-1-22 16 16 0 0 1 31 3 10 10 0 0 1 0 19Z"/>';
const icons = {
  sun: '<circle cx="32" cy="32" r="15" fill="#ffb632"/><path stroke="#ffb632" stroke-width="4" stroke-linecap="round" d="M32 5v5m0 44v5M5 32h5m44 0h5M13 13l4 4m30 30 4 4M13 51l4-4m30-30 4-4"/>',
  cloud,
  rain: `${cloud}<path stroke="#439ce9" stroke-width="4" stroke-linecap="round" d="M22 49l-3 6m15-6-5 10m17-10-3 6"/>`,
  snow: `${cloud}<g fill="#79b9eb"><circle cx="19" cy="51" r="3"/><circle cx="31" cy="56" r="3"/><circle cx="43" cy="51" r="3"/></g>`,
  storm: `${cloud}<path fill="#ffb632" d="M32 31h11L33 44h8L22 62l5-14h-8Z"/>`,
};

function escapeText(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function renderWidgetCard(card: Card) {
  const icon = card.weather
    ? `<svg width="56" height="56" viewBox="0 0 64 64">${icons[card.weather]}</svg>`
    : "";
  const rows =
    card.rows
      ?.map(
        ({ label, value }) =>
          `<div class="row"><span>${escapeText(label)}</span><b>${escapeText(value)}</b></div>`,
      )
      .join("") ?? "";
  return `<style>
*{box-sizing:border-box;min-width:0}
body{font:14px/1.35 system-ui,sans-serif;color:var(--tg-theme-text-color,#17212b);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.head,.hero{display:flex;align-items:center;justify-content:space-between;gap:10px}
.head{font-size:16px;font-weight:600;margin-bottom:10px}
.head span{font-size:12px;font-weight:500;text-align:right;color:var(--tg-theme-hint-color,#697887)}
.hero{padding:12px 14px;border-radius:12px;background:var(--tg-theme-secondary-bg-color,rgba(128,128,128,.1))}
.hero b{display:block;font-size:27px;line-height:1.2}
.hero span{display:block;margin-top:4px}
svg{flex:none}
.row{display:grid;grid-template-columns:36% 1fr;gap:10px;padding-top:10px;font-size:13px}
.row+.row{margin-top:9px;border-top:1px solid var(--tg-theme-section-separator-color,rgba(128,128,128,.2))}
.row span{color:var(--tg-theme-subtitle-text-color,var(--tg-theme-hint-color,#586778))}
.row b{text-align:right;font-weight:600}
</style>
<div class="head"><b>${escapeText(card.title)}</b>${card.context ? `<span>${escapeText(card.context)}</span>` : ""}</div>
<div class="hero"><div><b>${escapeText(card.value)}</b>${card.detail ? `<span>${escapeText(card.detail)}</span>` : ""}</div>${icon}</div>${rows}`;
}
