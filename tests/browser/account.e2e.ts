import { expect, type Page, test } from "@playwright/test";

async function fixture(page: Page, username = "stone") {
  let signedOut = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/admin/auth/logout") {
      expect(route.request().method()).toBe("POST");
      expect(route.request().headers()["x-csrf-token"]).toBe("fixture-csrf");
      signedOut = true;
    }
    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: { id: "fixture", username, operator: true },
                csrf: "fixture-csrf",
              }
            : path === "/api/admin/workspaces"
              ? [{ id: "fixture-workspace", name: "Theme preview" }]
              : {},
    });
  });
  return () => signedOut;
}

for (const width of [1280, 390]) {
  test(`account controls switch themes and keep logout working at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    const signedOut = await fixture(page);
    await page.goto("/admin");
    if (width <= 800)
      await page.getByRole("button", { name: "Open navigation" }).click();
    const trigger = page.getByRole("button", {
      name: "Account menu for stone",
    });
    const account = page.getByRole("region", { name: "Account menu" });
    await expect(account).toHaveCount(0);
    await expect(trigger).toBeInViewport();
    await expect(trigger).toContainText("stone");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(account).toBeInViewport();
    const triggerBounds = await trigger.boundingBox();
    const popupBounds = await account.boundingBox();
    expect(triggerBounds).not.toBeNull();
    expect(popupBounds).not.toBeNull();
    if (!triggerBounds || !popupBounds) throw Error("Missing popup geometry");
    expect(popupBounds.y + popupBounds.height).toBeLessThan(triggerBounds.y);
    await page.keyboard.press("Tab");
    await expect(
      account.getByRole("link", { name: "Model settings" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(account).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.locator("aside .brand").click();
    await expect(account).toHaveCount(0);
    await trigger.click();
    const logoutButton = account.getByRole("button", { name: "Sign out" });
    const darkSwitch = account.getByRole("button", {
      name: /dark theme/i,
    });
    await expect(darkSwitch).toBeVisible();
    await expect(logoutButton).toHaveText("Sign out");
    await expect(darkSwitch).toHaveText("");
    await expect(darkSwitch).toHaveAccessibleName("Switch to dark theme");
    await expect(darkSwitch).toHaveCSS("border-top-width", "0px");
    await logoutButton.focus();
    await page.keyboard.press("Tab");
    await expect(darkSwitch).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("aside")).toHaveCSS(
      "background-color",
      "rgb(30, 26, 23)",
    );
    await page.screenshot({
      path: test.info().outputPath("account-dark.png"),
      fullPage: true,
    });
    await page.reload();
    if (width <= 800)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await trigger.click();
    const lightSwitch = account.getByRole("button", {
      name: "Switch to light theme",
    });
    await expect(lightSwitch).toHaveText("");
    await lightSwitch.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("aside")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    await page.screenshot({
      path: test.info().outputPath("account-light.png"),
      fullPage: true,
    });
    const logout = await logoutButton.boundingBox();
    const theme = await darkSwitch.boundingBox();
    const row = await account.locator(".sidebar-account-actions").boundingBox();
    if (!logout || !theme || !row) throw Error("Missing account controls");
    expect(logout.x).toBeCloseTo(row.x);
    expect(theme.x + theme.width).toBeCloseTo(row.x + row.width);
    expect(theme.x).toBeGreaterThan(logout.x + logout.width);
    expect(logout.y).toBe(theme.y);
    expect(logout.width).toBeGreaterThanOrEqual(44);
    expect(logout.height).toBeGreaterThanOrEqual(44);
    expect(theme.width).toBeGreaterThanOrEqual(44);
    expect(theme.height).toBeGreaterThanOrEqual(44);
    expect((await trigger.boundingBox())?.height).toBeLessThanOrEqual(48);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await logoutButton.click();
    await expect.poll(signedOut).toBe(true);
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
}

test("saved theme applies before the application bundle loads", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => localStorage.setItem("telo.theme", "dark"));
  await page.route("**/assets/app.js?*", (route) => route.abort());
  await page.goto("/admin");
  await expect(page.locator("#root")).toBeEmpty();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#151210",
  );
});

test("theme defaults to the system preference and works without browser storage", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage unavailable", "SecurityError");
      },
    });
  });
  await fixture(page);
  await page.goto("/admin");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: /Account menu for/ }).click();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("guided setup keeps its footer theme toggle", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await fixture(page);
  await page.goto("/setup?new=1&step=workspace");
  const toggle = page.getByRole("button", { name: "Switch to dark theme" });
  await expect(toggle).toHaveText("");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Switch to light theme" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Account menu" })).toHaveCount(
    0,
  );
});

test("long account identities wrap without hiding either control", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await fixture(page, "a-long-account-name-that-needs-to-wrap-in-the-sidebar");
  await page.goto("/admin");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: /Account menu for/ }).click();
  await expect(
    page.getByRole("region", { name: "Account menu" }),
  ).toContainText("a-long-account-name-that-needs-to-wrap-in-the-sidebar");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Switch to (?:dark|light) theme/ }),
  ).toBeVisible();
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 320);
});
