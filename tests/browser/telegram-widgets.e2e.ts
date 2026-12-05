import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";

const guide = readFileSync(
  "src/skills/telegram-widgets/references/rendering.md",
  "utf8",
);
const example = /```html\n([\s\S]+?)\n```/.exec(guide)?.[1];
if (!example) throw Error("Widget example missing");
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
