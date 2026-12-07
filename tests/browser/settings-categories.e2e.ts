import { expect, type Page, test } from "@playwright/test";
import {
  workspacePath,
  workspaceSettingsPaths,
} from "../../src/admin/paths.ts";
import { settingsSchema } from "../../src/domain.ts";
import type { NotificationPage } from "../../src/github/notifications.ts";
import { emptyReview, type ReviewPage } from "../../src/review-bot/config.ts";

const id = "11443077-8cb9-4976-9fdb-bdea287790cd";
const overview = workspacePath(id);
const settings = (category: keyof typeof workspaceSettingsPaths) =>
  workspacePath(id, workspaceSettingsPaths[category]);
const githubEndpoint = `/api/admin/workspaces/${id}/github`;
const notifications: NotificationPage = {
  settings: { autoNotifyMaintainers: true, revision: 0 },
  canManage: false,
  webhookConfigured: false,
  autoRepositories: [],
  subscriptions: [],
  repositories: [],
};
const review: ReviewPage = {
  revision: 0,
  settings: emptyReview,
  webhookUrl: "https://example.com/github/webhook/fixture",
  webhookConfigured: false,
  tasks: [],
};

async function fixture(page: Page, operator = true) {
  const requests: string[] = [];
  const team = settingsSchema.parse({ name: "Acme", timezone: "Asia/Taipei" });
  let failGitHub = true;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    if (path === `${githubEndpoint}/notifications`) {
      await route.fulfill({ json: notifications });
      return;
    }
    if (path === `/api/admin/workspaces/${id}/plugins/review-bot`) {
      await route.fulfill({ json: review });
      return;
    }
    if (path === githubEndpoint && failGitHub) {
      await route.fulfill({
        status: 503,
        json: { error: "github_unavailable" },
      });
      return;
    }
    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: { id: "fixture", username: "fixture", operator },
                csrf: "fixture",
              }
            : path === "/api/admin/workspaces"
              ? [{ id, name: team.name }]
              : path === "/api/setup/progress"
                ? {
                    active: true,
                    workspaces: [{ id, settings: team }],
                    telegramTransport: "webhook",
                    bot: { username: "fixture_bot", visibleAll: true },
                  }
                : path.endsWith("/overview")
                  ? {
                      connections: operator
                        ? {
                            bot: { configured: true, username: "fixture_bot" },
                            github: { connected: false },
                          }
                        : undefined,
                    }
                  : path === githubEndpoint
                    ? { configured: false, canRegister: true, pending: false }
                    : path.endsWith("/settings")
                      ? { version: 4, settings: team }
                      : path.endsWith("-providers") || path.endsWith("/models")
                        ? { version: 1, revision: 0, providers: [] }
                        : {},
    });
  });
  return {
    requests,
    allowGitHub: () => {
      failGitHub = false;
    },
  };
}

for (const width of [1280, 390]) {
  test(`settings links preserve the category, selected workspace and browser history at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 850 });
    const { requests, allowGitHub } = await fixture(page);
    await page.goto(overview);
    const categories = page.getByRole("navigation", {
      name: "Settings categories",
    });
    await page.getByRole("link", { name: "Manage bot", exact: true }).click();
    await expect(page).toHaveURL(settings("bot"));
    await expect(
      categories.getByRole("link", { name: "Bot", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(categories).toHaveCSS("flex-direction", "row");
    const bot = page.getByRole("region", { name: "Telegram bot settings" });
    await expect(bot).toContainText("@fixture_bot");
    await expect(bot.locator("input, form")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Team", exact: true }),
    ).toHaveCount(0);
    expect(requests).not.toContain(githubEndpoint);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await page.screenshot({
      path: info.outputPath("bot-category.png"),
      fullPage: true,
    });

    await page.goBack();
    await expect(page).toHaveURL(overview);
    await page
      .getByRole("link", { name: "Manage GitHub", exact: true })
      .click();
    await expect(page).toHaveURL(settings("github"));
    const github = page.getByRole("region", { name: "GitHub connection" });
    const automation = page.getByRole("region", { name: "GitHub automation" });
    await expect(page.getByRole("alert")).toHaveText(
      "GitHub is unavailable. Try again shortly.",
    );
    await expect(automation.getByRole("link")).toHaveText([
      "GitHub notifications",
      "Review Bot",
    ]);
    await expect(
      github.getByText("Not connected", { exact: true }),
    ).toHaveCount(0);
    allowGitHub();
    await page
      .getByRole("button", { name: "Reload GitHub connection" })
      .click();
    await expect(
      github.getByText("Not connected", { exact: true }),
    ).toBeVisible();
    await expect(
      categories.getByRole("link", { name: "GitHub", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(bot).toHaveCount(0);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await page.screenshot({
      path: info.outputPath("github-category.png"),
      fullPage: true,
    });

    for (const [name, slug, editor] of [
      [
        "GitHub notifications",
        "github-notifications",
        "Edit maintainer notifications",
      ],
      ["Review Bot", "review-bot", "Edit Review Bot configuration"],
    ]) {
      await automation.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(workspacePath(id, `plugins/${slug}`));
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: editor })).toBeEnabled();
      await page.getByRole("link", { name: "GitHub settings" }).click();
      await expect(page).toHaveURL(settings("github"));
    }

    await categories
      .getByRole("link", { name: "Workspace", exact: true })
      .click();
    await expect(page).toHaveURL(settings("workspace"));
    await expect(
      categories.getByRole("link", { name: "Workspace", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("region", { name: "Team", exact: true }),
    ).toContainText("Acme");
    await expect(
      page.getByRole("region", { name: "Bot chat model" }),
    ).toHaveCount(0);
    await expect(github).toHaveCount(0);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await page.screenshot({
      path: info.outputPath("workspace-category.png"),
      fullPage: true,
    });
    await page.goBack();
    await page.reload();
    await expect(page).toHaveURL(settings("github"));
    await expect(github).toContainText("Not connected");
  });
}

test("workspace admins cannot open the operator categories by URL", async ({
  page,
}) => {
  const { requests } = await fixture(page, false);
  for (const category of ["bot", "github"] as const) {
    await page.goto(settings(category));
    await expect(
      page.getByRole("heading", { name: "Operator access required" }),
    ).toBeVisible();
    const categories = page.getByRole("navigation", {
      name: "Settings categories",
    });
    await expect(categories.getByRole("link")).toHaveText(["Workspace"]);
    await expect(
      page.getByRole("region", { name: "GitHub automation" }),
    ).toHaveCount(0);
  }
  expect(requests).not.toContain(githubEndpoint);
  expect(requests).not.toContain("/api/setup/progress");
  expect(
    requests.some(
      (path) =>
        path.includes("/api/admin/operator/") || path.endsWith("/models"),
    ),
  ).toBe(false);
});
