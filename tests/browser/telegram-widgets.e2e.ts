import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { renderWidgetCard } from "../../src/telegram/widget-card.ts";
import { forecast } from "../fixtures/telegram-widgets.ts";

const guide = readFileSync(
  "src/skills/telegram-widgets/references/rendering.md",
  "utf8",
);
const [breakdown, example] = Array.from(
  guide.matchAll(/```html\n([\s\S]+?)\n```/g),
  (match) => match[1],
);
if (!breakdown || !example) throw Error("Widget example missing");
const themeTokens = {
  light:
    "--tg-theme-bg-color:#ffffff;--tg-theme-text-color:#111827;--tg-theme-subtitle-text-color:#4b5563;--tg-theme-hint-color:#6b7280;--tg-theme-secondary-bg-color:#f3f4f6;--tg-theme-section-separator-color:#e5e7eb;--tg-theme-button-color:#3390ec;--tg-theme-button-text-color:#ffffff;background:#ffffff",
  dark: "--tg-theme-bg-color:#17212b;--tg-theme-text-color:#f5f5f5;--tg-theme-subtitle-text-color:#b1c3d5;--tg-theme-hint-color:#708499;--tg-theme-secondary-bg-color:#232e3c;--tg-theme-section-separator-color:#2b3949;--tg-theme-button-color:#5288c1;--tg-theme-button-text-color:#ffffff;background:#17212b",
};

test("widget guide example stays within Telegram HTML and zlib limits", () => {
  expect(guide).toContain("## Visual design guideline");
  expect(Buffer.byteLength(example)).toBeLessThanOrEqual(32768);
  expect(deflateSync(example, { level: 9 }).byteLength).toBeLessThanOrEqual(
    4096,
  );
});

for (const width of [320, 430]) {
  for (const theme of ["light", "dark"] as const) {
    test(`static chart shows every value without interaction at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      let requests = 0;
      page.on("request", () => requests++);
      expect(
        deflateSync(breakdown, { level: 9 }).byteLength,
      ).toBeLessThanOrEqual(4096);
      await page.setContent(
        `<!doctype html><style>:root{${themeTokens[theme]}}body{margin:8px 12px}</style>${breakdown}`,
      );
      await expect(page.getByText("24 checks")).toBeVisible();
      await expect(page.locator(".item b")).toHaveText(["12", "8", "4"]);
      await expect(page.locator("script, button, input, details")).toHaveCount(
        0,
      );
      const ratios = await page
        .locator(".bar")
        .evaluateAll((nodes) =>
          nodes.map(
            (node) => node.clientWidth / (node.parentElement?.clientWidth || 1),
          ),
        );
      for (const [i, n] of [12, 8, 4].entries())
        expect(ratios[i]).toBeCloseTo(n / 12, 2);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page.locator("body").evaluate((e) => e.clientHeight),
      ).toBeLessThan(560);
      expect(requests).toBe(0);
      await page.locator("html").screenshot({
        path: test.info().outputPath(`breakdown-${theme}-${width}.png`),
      });
    });
    test(`widget guide example supports local controls at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      let requests = 0;
      page.on("request", () => requests++);
      await page.setContent(
        `<!doctype html><style>:root{${themeTokens[theme]}}body{margin:8px 12px}</style>${example}`,
      );
      await expect(page.locator("#total")).toHaveText("USD 30");
      await expect(page.locator("#value")).toHaveText(
        "3 seats × USD 10 = USD 30",
      );
      await expect(
        page.getByRole("button", { name: "3", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "+ seat" }).click();
      await expect(page.locator("#total")).toHaveText("USD 40");
      await expect(page.locator("#value")).toHaveText(
        "4 seats × USD 10 = USD 40",
      );
      await page.getByRole("button", { name: "6", exact: true }).click();
      await expect(page.locator("#total")).toHaveText("USD 60");
      await expect(page.locator("#value")).toHaveText(
        "6 seats × USD 10 = USD 60",
      );
      await expect(
        page.getByRole("button", { name: "6", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "1", exact: true }).click();
      await expect(page.locator("#total")).toHaveText("USD 10");
      await expect(page.locator("#value")).toHaveText(
        "1 seat × USD 10 = USD 10",
      );
      await expect(page.getByRole("button", { name: "− seat" })).toBeDisabled();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator("body")
          .evaluate((e) => e.getBoundingClientRect().height),
      ).toBeLessThan(560);
      expect(requests).toBe(0);
      await page.getByRole("button", { name: "3", exact: true }).click();
      await page.screenshot({
        path: test.info().outputPath(`widget-${theme}-${width}.png`),
      });
    });
  }
}

for (const width of [320, 430]) {
  for (const theme of ["light", "dark"] as const) {
    test(`snapshot cards show the forecast and compact metrics at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      let requests = 0;
      page.on("request", () => requests++);
      const show = async (card: Parameters<typeof renderWidgetCard>[0]) => {
        const html = renderWidgetCard(card);
        expect(Buffer.byteLength(html)).toBeLessThanOrEqual(32768);
        expect(deflateSync(html, { level: 9 }).byteLength).toBeLessThanOrEqual(
          4096,
        );
        await page.setContent(
          `<!doctype html><style>:root{${themeTokens[theme]}}body{margin:8px 12px}</style>${html}`,
        );
        await expect(page.locator("body")).toContainText(card.title);
        await expect(page.locator("body")).toContainText(card.value);
        const layout = await page.locator("body").evaluate((body) => {
          const box = body.getBoundingClientRect();
          return {
            width: document.documentElement.scrollWidth,
            height: box.height,
            start: body.firstElementChild?.getBoundingClientRect().top,
            end: body.lastElementChild?.getBoundingClientRect().bottom,
            top: box.top,
            bottom: box.bottom,
          };
        });
        expect(layout.width).toBeLessThanOrEqual(width);
        expect(layout.height).toBeLessThan(560);
        expect(layout.start).toBe(layout.top);
        expect(layout.end).toBe(layout.bottom);
        await expect(page.locator("button, script, input, iframe")).toHaveCount(
          0,
        );
      };
      await show(forecast.card);
      await expect(page.locator("body")).toContainText("多云转小雨");
      await expect(page.locator("body")).toContainText("<3 级");
      await expect(page.locator("body")).not.toContainText("AQI");
      await expect(page.locator("svg")).toBeVisible();
      await page.locator("html").screenshot({
        path: test.info().outputPath(`forecast-${theme}-${width}.png`),
      });
      await show({
        title: "Release · client & API",
        context: "Last 24 hours",
        value: "12 / 14 passed",
        detail: "Two checks need attention",
        rows: [
          { label: "Tests", value: "1 failed" },
          { label: "Build", value: "1 pending" },
        ],
      });
      await expect(page.locator("svg")).toHaveCount(0);
      await page.locator("html").screenshot({
        path: test.info().outputPath(`metrics-${theme}-${width}.png`),
      });
      await show({
        title: "城".repeat(32),
        context: "期".repeat(20),
        value: "值".repeat(18),
        detail: "雨".repeat(40),
        weather: "rain",
        rows: Array(4).fill({ label: "风".repeat(14), value: "级".repeat(28) }),
      });
      await show({ title: "Next meeting", value: "15:00" });
      await expect(page.locator("body")).toHaveText("Next meeting 15:00");
      expect(requests).toBe(0);
    });
  }
}
