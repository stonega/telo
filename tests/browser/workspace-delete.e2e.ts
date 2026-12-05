import { expect, type Page, type Route, test } from "@playwright/test";
import { settingsSchema } from "../../src/domain.ts";

const primaryId = "d2ce2eab-3b09-4e8e-858e-75c20d832517";
const secondaryId = "88a1c640-7f0d-4c8d-9f44-16c2e4df0002";

async function fixture(
  page: Page,
  options: { includeSecondary?: boolean; name?: string } = {},
) {
  const { includeSecondary = true, name = "Alpha Workspace" } = options;
  const workspaces = [
    {
      id: primaryId,
      version: 3,
      settings: settingsSchema.parse({
        name,
        timezone: "Asia/Taipei",
      }),
    },
    ...(includeSecondary
      ? [
          {
            id: secondaryId,
            version: 1,
            settings: settingsSchema.parse({
              name: "Beta Workspace",
              timezone: "UTC",
            }),
          },
        ]
      : []),
  ];
  const deleted = new Set<string>();
  const deletes: { id: string; body: unknown }[] = [];

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    const deleteMatch = path.match(/^\/api\/admin\/workspaces\/([^/]+)$/);
    if (deleteMatch && method === "DELETE") {
      const id = deleteMatch[1] ?? "";
      const body = route.request().postDataJSON();
      deletes.push({ id, body });
      const target = workspaces.find((w) => w.id === id && !deleted.has(w.id));
      if (!target) {
        await route.fulfill({ status: 403, json: { error: "access_denied" } });
        return;
      }
      if (body.version !== target.version) {
        await route.fulfill({
          status: 409,
          json: { error: "version_conflict" },
        });
        return;
      }
      if (body.name !== target.settings.name) {
        await route.fulfill({
          status: 400,
          json: { error: "workspace_name_mismatch" },
        });
        return;
      }
      deleted.add(id);
      await route.fulfill({
        json: {
          ok: true,
          deletion: {
            requestedAt: "2026-12-05T00:00:00.000Z",
            providerState: "No provider-hosted sessions created.",
          },
        },
      });
      return;
    }

    const active = workspaces.filter((w) => !deleted.has(w.id));
    const settingsMatch = path.match(
      /^\/api\/admin\/workspaces\/([^/]+)\/settings$/,
    );
    if (settingsMatch) {
      const target = active.find((w) => w.id === settingsMatch[1]);
      if (!target) {
        await route.fulfill({ status: 403, json: { error: "access_denied" } });
        return;
      }
      await route.fulfill({
        json: { version: target.version, settings: target.settings },
      });
      return;
    }

    const overviewMatch = path.match(
      /^\/api\/admin\/workspaces\/([^/]+)\/overview$/,
    );
    if (overviewMatch) {
      const target = active.find((w) => w.id === overviewMatch[1]);
      if (!target) {
        await route.fulfill({ status: 403, json: { error: "access_denied" } });
        return;
      }
      await route.fulfill({
        json: {
          version: target.version,
          settings: target.settings,
          counts: { members: 0, runs: 0, workflows: 0 },
        },
      });
      return;
    }

    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/setup/progress"
            ? {
                active: false,
                version: 1,
                workspaces: active.map((w) => ({
                  id: w.id,
                  name: w.settings.name,
                  deleted: false,
                })),
              }
            : path === "/api/admin/auth/session"
              ? {
                  admin: {
                    id: "operator",
                    username: "fixture",
                    operator: true,
                  },
                  csrf: "test",
                }
              : path === "/api/admin/workspaces"
                ? active.map((w) => ({ id: w.id, name: w.settings.name }))
                : {},
    });
  });

  await page.goto(`/admin/settings?workspace=${primaryId}`);
  return { workspaces, deleted, deletes };
}

for (const width of [1280, 390]) {
  test(`delete workspace requires typing exact workspace name at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { deletes } = await fixture(page);

    const card = page.getByRole("region", { name: "Delete workspace" });
    const trigger = card.getByRole("button", { name: "Delete workspace" });
    await expect(card).toContainText("Permanently delete this workspace.");

    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Delete workspace?" });
    await expect(dialog).toContainText("Alpha Workspace");
    await expect(dialog).toContainText("cannot be undone");

    const input = dialog.getByLabel("Type Alpha Workspace to confirm");
    const confirm = dialog.getByRole("button", {
      name: "Delete workspace",
      exact: true,
    });
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });

    await expect(input).toBeFocused();
    await expect(confirm).toBeDisabled();

    // Wrong case or partial name keeps submit disabled
    await input.fill("alpha workspace");
    await expect(confirm).toBeDisabled();
    await input.fill("Alpha");
    await expect(confirm).toBeDisabled();
    expect(deletes).toHaveLength(0);

    // Cancel closes dialog and returns focus
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(deletes).toHaveLength(0);

    // Escape closes dialog
    await trigger.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(deletes).toHaveLength(0);

    // Exact match enables submit and deletes workspace
    await trigger.click();
    await expect(input).toHaveValue("");
    await input.fill("Alpha Workspace");
    await expect(confirm).toBeEnabled();
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await page.screenshot({
      path: test.info().outputPath(`delete-light-${width}.png`),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await page.screenshot({
      path: test.info().outputPath(`delete-dark-${width}.png`),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });

    await confirm.click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: "Workspace deleted." }),
    ).toBeVisible();
    expect(deletes).toEqual([
      { id: primaryId, body: { version: 3, name: "Alpha Workspace" } },
    ]);

    // Switches to remaining workspace overview
    await expect(page).toHaveURL(
      new RegExp(`/admin/overview\\?workspace=${secondaryId}`),
    );
    if (width <= 800) {
      await page.getByRole("button", { name: "Open navigation" }).click();
    }
    await expect(page.getByRole("button", { name: "Workspace" })).toContainText(
      "Beta Workspace",
    );
  });
}

test("deleting the last workspace navigates to setup for operators", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { deletes } = await fixture(page, { includeSecondary: false });

  await page
    .getByRole("region", { name: "Delete workspace" })
    .getByRole("button", { name: "Delete workspace" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Delete workspace?" });
  await dialog
    .getByLabel("Type Alpha Workspace to confirm")
    .fill("Alpha Workspace");
  await dialog
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();

  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "Workspace deleted." }),
  ).toBeVisible();
  expect(deletes).toEqual([
    { id: primaryId, body: { version: 3, name: "Alpha Workspace" } },
  ]);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("button", { name: "Workspace", exact: true }),
  ).toContainText("No workspaces yet");
});

test("pending deletion locks dismissal and handles version conflict recovery", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { workspaces, deletes } = await fixture(page);
  let held: Route | undefined;
  await page.route(`**/api/admin/workspaces/${primaryId}`, async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    held = route;
  });

  await page
    .getByRole("region", { name: "Delete workspace" })
    .getByRole("button", { name: "Delete workspace" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Delete workspace?" });
  await dialog
    .getByLabel("Type Alpha Workspace to confirm")
    .fill("Alpha Workspace");
  await dialog
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();

  await expect(
    dialog.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Working…" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect.poll(() => !!held).toBe(true);

  const primary = workspaces[0];
  if (!primary) throw new Error("missing primary fixture workspace");
  primary.version = 4;
  primary.settings.name = "Renamed Workspace";
  await held?.fulfill({ status: 409, json: { error: "version_conflict" } });

  await expect(dialog.getByRole("alert")).toContainText("version_conflict");
  await dialog.getByRole("button", { name: "Reload current version" }).click();
  await expect(dialog).toHaveCount(0);

  await page.unroute(`**/api/admin/workspaces/${primaryId}`);
  await page
    .getByRole("region", { name: "Delete workspace" })
    .getByRole("button", { name: "Delete workspace" })
    .click();
  await dialog
    .getByLabel("Type Renamed Workspace to confirm")
    .fill("Renamed Workspace");
  await dialog
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();

  await expect(dialog).toHaveCount(0);
  expect(deletes).toEqual([
    { id: primaryId, body: { version: 4, name: "Renamed Workspace" } },
  ]);
});
