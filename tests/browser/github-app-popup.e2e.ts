import { expect, type Page, test } from "@playwright/test";
import { settingsSchema } from "../../src/domain.ts";
import type { GitHubPage } from "../../src/github/config.ts";

const workspaceId = "b8b4e11d-26ab-4d04-9530-8c34cb0a2a4f";
const endpoint = `/api/admin/workspaces/${workspaceId}/github`;

async function fixture(page: Page) {
  let configured = false;
  const registerBodies: Record<string, unknown>[] = [];
  const githubPage = (): GitHubPage =>
    configured
      ? {
          configured: true,
          canRegister: false,
          dedicatedApp: true,
          appSlug: "telo-fixture",
          installUrl: "https://github.com/apps/telo-fixture/installations/new",
          revision: 1,
          pending: false,
          installations: [],
        }
      : {
          configured: false,
          canRegister: true,
          dedicatedApp: true,
          revision: 0,
          pending: false,
          installations: [],
        };

  await page.context().route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (
      path === `${endpoint}/register` &&
      route.request().method() === "POST"
    ) {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      registerBodies.push(body);
      await route.fulfill({
        json: {
          url: "https://github.com/settings/apps/new?state=popup_fixture_state_1234567890",
          manifest: {
            name: body.name ?? "telo",
            url: url.origin,
            redirect_url: `${url.origin}/api/admin/github/app/callback`,
            callback_urls: [`${url.origin}/api/admin/github/callback`],
          },
        },
      });
      return;
    }
    if (path === "/api/admin/github/app/callback") {
      const code = url.searchParams.get("code");
      if (code === "fixture-manifest-code") {
        configured = true;
        await route.fulfill({
          status: 302,
          headers: {
            location: `${url.origin}/admin/github-popup?workspace=${workspaceId}&github=app-created`,
          },
        });
      } else {
        await route.fulfill({
          status: 302,
          headers: {
            location: `${url.origin}/admin/github-popup?github=registration-failed`,
          },
        });
      }
      return;
    }
    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: { id: "fixture", username: "fixture", operator: true },
                csrf: "test",
              }
            : path === "/api/admin/workspaces"
              ? [{ id: workspaceId, name: "GitHub popup fixture" }]
              : path === endpoint
                ? githubPage()
                : path.endsWith("/overview")
                  ? {
                      version: 1,
                      settings: settingsSchema.parse({
                        name: "GitHub popup fixture",
                        timezone: "Asia/Taipei",
                      }),
                      counts: {
                        members: 1,
                        runs: 0,
                        workflows: 0,
                        codingTasks: 0,
                      },
                      connections: {
                        bot: { configured: false },
                        github: { connected: false },
                      },
                    }
                  : {},
    });
  });

  await page.goto(`/admin/workspaces/${workspaceId}`);
  await page.getByRole("link", { name: "Manage GitHub" }).click();
  const manage = page.getByRole("region", { name: "GitHub connection" });
  await expect(manage).toBeVisible();
  return {
    manage,
    registerBodies,
    markConfigured: () => {
      configured = true;
    },
  };
}

test("Create GitHub App opens a browser popup, auto-closes on callback, and refreshes Manage GitHub", async ({
  page,
}) => {
  const { manage, registerBodies, markConfigured } = await fixture(page);
  const settingsUrl = page.url();

  await page
    .context()
    .route("https://github.com/settings/apps/new**", async (route) => {
      expect(route.request().method()).toBe("POST");
      const manifest = JSON.parse(
        new URLSearchParams(route.request().postData() ?? "").get("manifest") ??
          "{}",
      );
      expect(manifest.redirect_url).toBe(
        `${new URL(settingsUrl).origin}/api/admin/github/app/callback`,
      );
      markConfigured();
      await route.fulfill({
        status: 303,
        headers: {
          location: `${new URL(settingsUrl).origin}/admin/github-popup?workspace=${workspaceId}&github=app-created`,
        },
      });
    });

  await manage
    .getByRole("button", { name: "Create GitHub App", exact: true })
    .click();
  const createDialog = page.getByRole("dialog", {
    name: "Create GitHub App",
    exact: true,
  });
  await expect(createDialog).toBeVisible();

  const popupPromise = page.waitForEvent("popup");
  await createDialog
    .getByRole("button", { name: "Continue to GitHub", exact: true })
    .click();
  const popup = await popupPromise;
  await popup.waitForEvent("close");

  expect(registerBodies).toHaveLength(1);
  expect(registerBodies[0]?.source).toBe("popup");
  await expect(page).toHaveURL(settingsUrl);
  await expect(createDialog).toHaveCount(0);
  await expect(manage).toBeVisible();
  await expect(
    manage.getByText(
      "GitHub App created. Install it on the repositories you need, then connect this workspace.",
    ),
  ).toBeVisible();
  await expect(manage.getByText("telo-fixture", { exact: true })).toBeVisible();
  await expect(
    manage.getByRole("button", { name: "Connect GitHub", exact: true }),
  ).toBeEnabled();
});

test("Failed GitHub App popup callback closes the popup and reports failure in Manage GitHub", async ({
  page,
}) => {
  const { manage } = await fixture(page);

  await page
    .context()
    .route("https://github.com/settings/apps/new**", async (route) => {
      await route.fulfill({
        status: 303,
        headers: {
          location: `${new URL(page.url()).origin}/admin/github-popup?github=registration-failed`,
        },
      });
    });

  await manage
    .getByRole("button", { name: "Create GitHub App", exact: true })
    .click();
  const createDialog = page.getByRole("dialog", {
    name: "Create GitHub App",
    exact: true,
  });
  const popupPromise = page.waitForEvent("popup");
  await createDialog
    .getByRole("button", { name: "Continue to GitHub", exact: true })
    .click();
  const popup = await popupPromise;
  await popup.waitForEvent("close");

  await expect(createDialog).toHaveCount(0);
  await expect(manage.getByRole("alert")).toContainText(
    "GitHub App setup did not complete.",
  );
});

test("Manually closing the GitHub App popup unlocks the Create GitHub App dialog", async ({
  page,
}) => {
  const { manage } = await fixture(page);

  await page
    .context()
    .route("https://github.com/settings/apps/new**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body>GitHub App Manifest Page</body></html>",
      });
    });

  await manage
    .getByRole("button", { name: "Create GitHub App", exact: true })
    .click();
  const createDialog = page.getByRole("dialog", {
    name: "Create GitHub App",
    exact: true,
  });
  const popupPromise = page.waitForEvent("popup");
  await createDialog
    .getByRole("button", { name: "Continue to GitHub", exact: true })
    .click();
  const popup = await popupPromise;
  await expect(popup.locator("body")).toContainText("GitHub App Manifest Page");
  await popup.close();

  await expect(
    createDialog.getByRole("button", {
      name: "Continue to GitHub",
      exact: true,
    }),
  ).toBeEnabled();
});
