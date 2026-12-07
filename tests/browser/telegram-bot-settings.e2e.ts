import { expect, type Page, type Route, test } from "@playwright/test";

const id = "41c04797-8014-4fd0-9342-586c7dfab142";
const origin = "https://workspace-bots-with-a-long-address.example.test";
const credentialsPath = `/api/setup/workspaces/${id}/telegram`;
const registerPath = `${credentialsPath}/webhook`;
const botUrl = `${origin}/telegram/webhook/${id}`;

async function fixture(page: Page, mode: "webhook" | "polling", hasBot = true) {
  const saves: Route[] = [];
  const retries: Route[] = [];
  let heldProgress: Promise<{ status?: number; json: unknown }> | undefined;
  const progress = {
    active: true,
    telegramTransport: mode,
    telegramMiniAppUrl: `${origin}/mini`,
    webhookReady: true,
    workspaces: [
      {
        id,
        settings: { name: "Bot settings" },
        telegram: {
          version: 2,
          bot: hasBot ? { username: "workspace_bot" } : undefined,
          webhookReady: false,
          webhookUrl: botUrl,
        },
      },
    ],
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/setup/progress" && heldProgress) {
      await route.fulfill(await heldProgress);
      return;
    }
    if (path === credentialsPath) {
      saves.push(route);
      return;
    }
    if (path === registerPath) {
      retries.push(route);
      return;
    }
    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: { id: "operator", operator: true, username: "operator" },
                csrf: "fixture",
              }
            : path === "/api/admin/workspaces"
              ? [{ id, name: "Bot settings" }]
              : path === `/api/admin/workspaces/${id}/overview`
                ? {
                    connections: {
                      bot: {
                        configured: hasBot,
                        username: hasBot ? "workspace_bot" : undefined,
                      },
                      github: { connected: false },
                    },
                  }
                : path === "/api/setup/progress"
                  ? progress
                  : path.endsWith("-providers") || path.endsWith("/models")
                    ? { version: 1, revision: 0, providers: [] }
                    : {},
    });
  });
  await page.goto(`/admin/workspaces/${id}/overview`);
  const manage = page.getByRole("link", { name: "Manage bot", exact: true });
  await expect(manage).toHaveAttribute(
    "href",
    `/admin/workspaces/${id}/settings/bot`,
  );
  const card = page.getByRole("region", { name: "Telegram connection" });
  const dialog = page.getByRole("dialog", { name: "Manage Telegram bot" });
  return {
    card,
    manage,
    dialog,
    progress,
    retries,
    saves,
    pauseProgress() {
      const { promise, resolve } = Promise.withResolvers<{
        status?: number;
        json: unknown;
      }>();
      heldProgress = promise;
      return resolve;
    },
    resumeProgress() {
      heldProgress = undefined;
    },
  };
}

for (const width of [1280, 390]) {
  test(`dedicated webhook registration failure and retry stay in Manage bot at ${width}px`, async ({
    page,
    context,
  }, info) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height: 844 });
    const {
      card,
      manage,
      dialog,
      pauseProgress,
      resumeProgress,
      progress,
      retries,
      saves,
    } = await fixture(page, "webhook");
    const finishLoad = pauseProgress();
    await manage.click();
    await expect(page).toHaveURL(`/admin/workspaces/${id}/settings/bot`);
    const settings = page.getByRole("region", {
      name: "Telegram bot settings",
    });
    await expect(settings.getByText("Group privacy mode")).toBeVisible();
    await expect(
      settings.getByRole("button", { name: "Edit bot settings" }),
    ).toBeDisabled();
    await expect(settings.locator(".skeleton").first()).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("bot-loading.png") });
    finishLoad({ status: 502, json: { error: "unavailable" } });
    await expect(card.getByText("Bot details unavailable.")).toBeVisible();
    resumeProgress();
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(card.locator("input, form")).toHaveCount(0);
    await card.getByRole("button", { name: "Edit bot connection" }).click();
    await expect(dialog.getByText("Current bot: @workspace_bot")).toBeVisible();
    await expect(dialog.getByText("Webhook: Not registered")).toBeVisible();
    for (const [name, url] of [
      ["Mini App URL", `${origin}/mini`],
      ["Telegram webhook", botUrl],
    ]) {
      await dialog.getByRole("button", { name: `Copy ${name}` }).click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        url,
      );
    }
    const input = dialog.getByLabel("New bot token");
    await input.fill("500:fixture-token");
    await dialog.getByRole("button", { name: "Save token" }).click();
    await expect.poll(() => saves.length).toBe(1);
    await expect(
      dialog.getByRole("button", { name: "Saving…" }),
    ).toBeDisabled();
    const connection = progress.workspaces[0]?.telegram;
    if (!connection) throw Error("Missing test bot");
    connection.version++;
    await saves[0]?.fulfill({
      json: {
        ...progress,
        webhookRegistrationError: "telegram_destination_rejected",
      },
    });
    await expect(input).toHaveValue("");
    await expect(dialog.getByRole("alert")).toContainText(
      "Bot token saved. Telegram rejected",
    );
    await expect(dialog.getByRole("alert")).not.toContainText("fixture-token");
    await dialog.screenshot({ path: info.outputPath("bot-webhook-error.png") });
    await dialog
      .getByRole("button", { name: "Retry webhook registration" })
      .click();
    await expect.poll(() => retries.length).toBe(1);
    await expect(
      dialog.getByRole("button", { name: "Registering…" }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "Close Manage Telegram bot" }),
    ).toBeDisabled();
    expect(retries[0]?.request().postDataJSON()).toEqual({});
    await dialog.screenshot({
      path: info.outputPath("bot-webhook-pending.png"),
    });
    connection.webhookReady = true;
    await retries[0]?.fulfill({ json: { url: botUrl } });
    await expect(dialog.getByText("Webhook: Registered")).toBeVisible();
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    expect(saves).toHaveLength(1);
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await dialog.screenshot({
      path: info.outputPath("bot-webhook-registered.png"),
    });
  });
}

test("an unsaved bot has a token editor, and polling shows no webhook action", async ({
  page,
}) => {
  const { card, manage, dialog, progress, saves, retries } = await fixture(
    page,
    "polling",
    false,
  );
  await manage.click();
  await card.getByRole("button", { name: "Set token" }).click();
  await expect(dialog.getByText("No bot configured.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /webhook/i })).toHaveCount(0);
  await dialog.getByLabel("New bot token").fill("500:fixture-polling-token");
  await dialog.getByRole("button", { name: "Save token" }).click();
  await expect.poll(() => saves.length).toBe(1);
  const connection = progress.workspaces[0]?.telegram;
  if (!connection) throw Error("Missing test bot slot");
  connection.bot = { username: "workspace_bot" };
  await saves[0]?.fulfill({ json: progress });
  await expect(dialog).toHaveCount(0);
  await card.getByRole("button", { name: "Edit bot connection" }).click();
  await expect(
    dialog.getByText("Telegram uses polling. No webhook is needed."),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: /webhook/i })).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Copy Mini App URL" }),
  ).toBeVisible();
  expect(retries).toHaveLength(0);
});

test("Sync targets the selected bot and keeps the saved settings visible on failure", async ({
  page,
}) => {
  const { manage, progress } = await fixture(page, "webhook");
  const requests: Route[] = [];
  await page.route(
    (url) => url.pathname === "/api/admin/operator/bot-settings/sync",
    (route) => {
      requests.push(route);
    },
  );
  await manage.click();
  const summary = page.getByRole("region", { name: "Telegram bot settings" });
  await summary.getByRole("button", { name: "Sync", exact: true }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]?.request().method()).toBe("POST");
  expect(
    new URL(requests[0]?.request().url() ?? "").searchParams.get("workspace"),
  ).toBe(id);
  await expect(
    summary.getByRole("button", { name: "Syncing…" }),
  ).toBeDisabled();
  await expect(
    summary.getByRole("button", { name: "Edit bot settings" }),
  ).toBeDisabled();
  await expect(summary).toContainText("@workspace_bot");
  await requests[0]?.fulfill({
    status: 502,
    json: { error: "telegram_unavailable" },
  });
  await expect(page.getByRole("alert")).toContainText("telegram_unavailable");
  await expect(summary).toContainText("@workspace_bot");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect.poll(() => requests.length).toBe(2);
  const bot = progress.workspaces[0]?.telegram.bot;
  if (!bot) throw Error("Missing fixture bot");
  bot.username = "renamed_workspace_bot";
  await requests[1]?.fulfill({ json: progress });
  await expect(summary).toContainText("@renamed_workspace_bot");
  await expect(page.getByRole("status")).toContainText(
    "Bot settings synced from Telegram.",
  );
});
