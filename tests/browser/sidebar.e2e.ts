import { expect, type Page, type Route, test } from "@playwright/test";

async function fixture(page: Page, workspaces = true, operator = true) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: {
                  id: "fixture",
                  username: "stone",
                  operator,
                  telegramId: "123",
                },
                csrf: "fixture",
              }
            : path === "/api/admin/workspaces"
              ? workspaces
                ? [
                    { id: "one", name: "Main workspace" },
                    { id: "two", name: "Second workspace" },
                  ]
                : []
              : path === "/api/admin/operator/health"
                ? {
                    workers: 1,
                    pending: 0,
                    oldest_seconds: 0,
                    failed_runs: 6,
                    unknown_deliveries: 0,
                    paused: false,
                    audit: [],
                  }
                : path === "/api/admin/operator/logs"
                  ? { items: [], retentionDays: 7, maxEntries: 10000 }
                  : path === "/api/setup/progress"
                    ? { workspaces: [], version: 1 }
                    : path.endsWith("/settings")
                      ? {
                          version: 1,
                          settings: {
                            name: path.includes("/two/")
                              ? "Second workspace"
                              : "Main workspace",
                            timezone: "UTC",
                            currency: "USD",
                            retentionDays: 30,
                            monthlyBudgetUsd: null,
                            runBudgetUsd: null,
                            missedRunMinutes: 5,
                            paused: false,
                          },
                        }
                      : path.endsWith("/threads")
                        ? { items: [], total: 0, offset: 0, limit: 25 }
                        : path.includes("/threads/")
                          ? {
                              mode: "operator",
                              total: 0,
                              offset: 0,
                              limit: 25,
                              thread: {
                                id: "thread-1",
                                kind: "standalone",
                                title: "Fixture thread",
                                at: "2026-10-17T10:00:00Z",
                                updatedAt: "2026-10-17T10:00:00Z",
                                status: "succeeded",
                                requestCount: 0,
                                user: { id: "101", name: "Alice" },
                                participants: [],
                                participantCount: 0,
                              },
                              items: [],
                            }
                          : {},
    });
  });
}

for (const width of [320, 390, 800]) {
  test(`mobile navigation is a dismissible left sheet at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await fixture(page);
    await page.goto("/admin/operations");
    const trigger = page.getByRole("button", { name: "Open navigation" });
    const sheet = page.getByRole("dialog", { name: "Navigation", exact: true });
    const main = page.locator("main");
    const header = page.locator(".mobile-header");
    const version = page.locator(".app-version");
    await expect(trigger).toBeVisible();
    await expect(header.locator(".mobile-brand")).toHaveText("Telo");
    await expect(page.locator("aside")).toHaveCount(0);
    const before = await main.boundingBox();
    expect(before?.y).toBe(64);
    const label = await version.boundingBox();
    expect(label?.y).toBe(0);
    expect((label?.x ?? 0) + (label?.width ?? 0)).toBeLessThanOrEqual(
      width - 12,
    );
    await page.screenshot({ path: info.outputPath("mobile-closed.png") });
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(sheet).toBeVisible();
    await expect(sheet.locator(".brand")).toHaveText("Telo");
    const bounds = await sheet.boundingBox();
    expect(bounds?.x).toBe(0);
    expect(bounds?.y).toBe(0);
    expect(bounds?.height).toBe(844);
    expect(bounds?.width).toBeLessThanOrEqual(width - 48);
    expect(await main.boundingBox()).toEqual(before);
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    const close = sheet.getByRole("button", { name: "Close Navigation" });
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
      sheet.getByRole("button", { name: /Account menu for/ }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await sheet.locator("aside").evaluate((node) => {
      node.scrollTop = 0;
    });
    await page.screenshot({ path: info.outputPath("mobile-open.png") });
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.mouse.click(width - 10, 150);
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await close.click();
    await expect(sheet).toHaveCount(0);
    await trigger.click();
    await sheet.getByRole("link", { name: "Operations", exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await trigger.click();
    await sheet.getByRole("button", { name: "Workspace", exact: true }).click();
    await sheet
      .getByRole("menuitemradio", { name: "Second workspace" })
      .click();
    await expect(page).toHaveURL(/\/admin\/workspaces\/two\/operations$/);
    await expect(sheet).toHaveCount(0);
    await trigger.click();
    await expect(
      sheet.getByRole("button", { name: "Workspace", exact: true }),
    ).toContainText("Second workspace");
    await sheet
      .getByRole("link", { name: "Runtime logs", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/workspaces\/two\/logs$/);
    await expect(sheet).toHaveCount(0);
    await trigger.click();
    await page.goBack();
    await expect(sheet).toHaveCount(0);
    await main.evaluate((node) => {
      node.style.minHeight = "1800px";
    });
    await page.evaluate(() => window.scrollTo(0, 500));
    expect((await header.boundingBox())?.y).toBe(0);
    expect((await version.boundingBox())?.y).toBe(0);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
    await trigger.click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toHaveCount(0);
    await expect(page.locator("aside")).toBeVisible();
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
    expect((await version.boundingBox())?.y).toBeGreaterThan(850);
    await page.setViewportSize({ width, height: 844 });
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
}

test("short-screen navigation scrolls to account controls and respects workspace permissions", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await fixture(page, true, false);
  await page.goto("/admin/operations");
  await page.getByRole("button", { name: "Open navigation" }).click();
  const sheet = page.getByRole("dialog", { name: "Navigation", exact: true });
  await expect(
    sheet.getByRole("link", { name: "Operations", exact: true }),
  ).toHaveCount(0);
  await expect(
    sheet.getByRole("link", { name: "Runtime logs", exact: true }),
  ).toHaveCount(0);
  await expect(sheet.getByText("GLOBAL", { exact: true })).toHaveCount(0);
  await expect(
    sheet.getByRole("link", { name: "Settings", exact: true }),
  ).toBeVisible();
  await expect(
    sheet.getByRole("link", { name: "Plugins", exact: true }),
  ).toHaveCount(0);
  await sheet.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(
    sheet.getByRole("menu", { name: "Workspaces" }).getByRole("separator"),
  ).toHaveCount(0);
  await expect(
    sheet.getByRole("menuitem", { name: "New workspace" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeVisible();
  const account = sheet.getByRole("button", { name: /Account menu for/ });
  await expect(account).toBeInViewport();
  await account.click();
  const popup = sheet.getByRole("region", { name: "Account menu" });
  await expect(
    popup.getByRole("button", { name: "Sign out" }),
  ).toBeInViewport();
  await expect(
    popup.getByRole("button", { name: "Switch to light theme" }),
  ).toBeInViewport();
  await expect(popup.getByRole("navigation", { name: "Global" })).toHaveCount(
    0,
  );
  await page.screenshot({ path: info.outputPath("mobile-short-dark.png") });
});

for (const width of [1280, 390]) {
  test(`operator navigation shows Operations and Runtime logs before Settings at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await fixture(page);
    await page.goto("/admin/workspaces/one/operations");
    if (width === 390)
      await page.getByRole("button", { name: "Open navigation" }).click();

    const sidebar = page.locator("aside");
    const picker = sidebar.getByRole("button", {
      name: "Workspace",
      exact: true,
    });
    await expect(picker).toHaveText("Main workspace");
    await expect(picker).toHaveAccessibleDescription("Main workspace");
    await expect(sidebar.getByText("Workspace", { exact: true })).toHaveCount(
      0,
    );
    await expect(sidebar.locator("nav > :nth-last-child(-n + 4)")).toHaveText([
      "Plugins",
      "Operations",
      "Runtime logs",
      "Settings",
    ]);
    const account = sidebar.getByRole("button", { name: /Account menu for/ });
    await expect(sidebar.getByText("GLOBAL", { exact: true })).toHaveCount(0);
    await sidebar.screenshot({ path: info.outputPath("sidebar.png") });
    await account.click();
    const popup = sidebar.getByRole("region", { name: "Account menu" });
    const global = popup.getByRole("navigation", { name: "Global" });
    await expect(global.getByRole("link")).toHaveText([
      "Model settings",
      "Site domain",
    ]);
    await expect(popup.getByText("GLOBAL", { exact: true })).toHaveCount(0);
    await sidebar.screenshot({ path: info.outputPath("sidebar-global.png") });
    await page.keyboard.press("Escape");
    await expect(global).toHaveCount(0);
    await expect(account).toBeFocused();
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`account divider spans the sidebar at ${width}px in ${colorScheme} mode`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await fixture(page);
      await page.goto("/admin/workspaces/one/operations");
      const sidebar = page.locator("aside");
      const sheet = page.getByRole("dialog", {
        name: "Navigation",
        exact: true,
      });
      if (width === 390)
        await page.getByRole("button", { name: "Open navigation" }).click();

      const trigger = sidebar.getByRole("button", { name: /Account menu for/ });
      await expect(trigger).toBeInViewport();
      const surface = width === 390 ? sheet : sidebar;
      const edges = await surface.evaluate((node) => ({
        x: node.getBoundingClientRect().left + node.clientLeft,
        width: node.clientWidth,
      }));
      const footer = sidebar.locator(".sidebar-account");
      await expect(footer).toHaveCSS("border-top-width", "1px");
      expect(await footer.boundingBox()).toMatchObject(edges);

      const row = await sidebar
        .getByRole("link", { name: "Overview" })
        .boundingBox();
      const rowEdges = { x: row?.x, width: row?.width };
      expect(await trigger.boundingBox()).toMatchObject(rowEdges);
      expect(row?.width).toBeLessThan(edges.width);
      await surface.screenshot({
        path: info.outputPath("account-divider.png"),
      });

      await trigger.click();
      const popup = sidebar.getByRole("region", { name: "Account menu" });
      await expect(popup).toBeInViewport();
      expect(await popup.boundingBox()).toMatchObject(rowEdges);
      await surface.screenshot({ path: info.outputPath("account-popup.png") });
    });

    test(`workspace selector aligns with sidebar links at ${width}px in ${colorScheme} mode`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await fixture(page);
      await page.goto("/admin/workspaces/one/operations");
      if (width === 390)
        await page.getByRole("button", { name: "Open navigation" }).click();

      const sidebar = page.locator("aside");
      const nav = sidebar.getByRole("navigation", { name: "Sidebar" });
      const overview = nav.getByRole("link", { name: "Overview", exact: true });
      const picker = sidebar.getByRole("button", {
        name: "Workspace",
        exact: true,
      });
      await expect(picker).toBeVisible();
      const row = await overview.boundingBox();
      const edges = { x: row?.x, width: row?.width };
      expect(await picker.boundingBox()).toMatchObject(edges);
      expect((await picker.getByText("Main workspace").boundingBox())?.x).toBe(
        (await overview.locator("svg").boundingBox())?.x,
      );
      await sidebar.screenshot({
        path: info.outputPath("selector-closed.png"),
      });

      await picker.click();
      const menu = sidebar.getByRole("menu", { name: "Workspaces" });
      await expect(
        menu.getByRole("menuitemradio", { name: "Main workspace" }),
      ).toHaveAttribute("aria-checked", "true");
      expect(await menu.boundingBox()).toMatchObject(edges);
      await sidebar.screenshot({ path: info.outputPath("selector-open.png") });
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(picker).toBeFocused();
    });

    test(`sidebar icons stay aligned with readable links at ${width}px in ${colorScheme} mode`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await fixture(page);
      await page.route("**/api/setup/progress", (route) =>
        route.fulfill({ json: { active: false, workspaces: [], version: 1 } }),
      );
      await page.goto("/admin/workspaces/one/operations");
      if (width === 390)
        await page.getByRole("button", { name: "Open navigation" }).click();

      const sidebar = page.locator("aside");
      const nav = sidebar.getByRole("navigation", { name: "Sidebar" });
      await page.screenshot({ path: info.outputPath("sidebar-icons-top.png") });
      await sidebar.getByRole("button", { name: /Account menu for/ }).click();
      const setup = sidebar.getByRole("link", { name: "Setup", exact: true });
      await expect(setup).toBeVisible();
      const links = sidebar.getByRole("link");
      const icons = sidebar.locator(
        'a > svg[aria-hidden="true"][focusable="false"]',
      );
      await expect(icons).toHaveCount(await links.count());
      const layout = await icons.evaluateAll((nodes) =>
        nodes.map((icon) => {
          const bounds = icon.getBoundingClientRect();
          const link = icon.closest("a");
          return {
            x: bounds.x,
            navigation: link?.closest("nav")?.getAttribute("aria-label"),
            size: [bounds.width, bounds.height],
            linkHeight: link?.getBoundingClientRect().height ?? 0,
            inheritsColor:
              link &&
              getComputedStyle(icon).color === getComputedStyle(link).color,
            glyph: icon.innerHTML,
          };
        }),
      );
      for (const group of ["Sidebar", "Global"]) {
        expect(
          new Set(
            layout
              .filter(({ navigation }) => navigation === group)
              .map(({ x }) => x),
          ).size,
        ).toBe(1);
      }
      expect(new Set(layout.map(({ glyph }) => glyph)).size).toBe(
        layout.length,
      );
      for (const { size, linkHeight, inheritsColor } of layout) {
        expect(size).toEqual([18, 18]);
        expect(linkHeight).toBeGreaterThanOrEqual(width === 390 ? 44 : 40);
        expect(inheritsColor).toBe(true);
      }

      const operations = nav.getByRole("link", {
        name: "Operations",
        exact: true,
      });
      await expect(operations).toHaveAttribute("aria-current", "page");
      await expect(operations).toHaveClass("active");
      await setup.scrollIntoViewIfNeeded();
      await expect(setup).toBeInViewport();
      await page.screenshot({
        path: info.outputPath("sidebar-icons-bottom.png"),
      });
    });

    test(`New workspace hover preserves the divider at ${width}px in ${colorScheme} mode`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await fixture(page);
      await page.goto("/admin/operations?workspace=two");
      if (width === 390)
        await page.getByRole("button", { name: "Open navigation" }).click();
      const picker = page.getByRole("button", {
        name: "Workspace",
        exact: true,
      });
      await picker.click();
      const menu = page.getByRole("menu", { name: "Workspaces" });
      const divider = menu.getByRole("separator");
      const create = menu.getByRole("menuitem", { name: "New workspace" });
      await expect(
        menu.getByRole("menuitemradio", { name: "Second workspace" }),
      ).toHaveAttribute("aria-checked", "true");
      const borderColor = await menu.evaluate(
        (el) => getComputedStyle(el).borderTopColor,
      );
      await expect(divider).toHaveCSS("border-top-width", "1px");
      await expect(divider).toHaveCSS("border-top-style", "solid");
      await expect(divider).toHaveCSS("border-top-color", borderColor);
      const idleFill = await create.evaluate(
        (el) => getComputedStyle(el).backgroundColor,
      );
      await create.hover();
      await expect(create).not.toHaveCSS("background-color", idleFill);
      await expect(divider).toHaveCSS("border-top-color", borderColor);
      await menu.screenshot({
        path: info.outputPath("workspace-menu-hover.png"),
      });
      await picker.hover();
      await page.keyboard.press("End");
      await expect(create).toBeFocused();
      await expect(create).toHaveCSS("outline-style", "solid");
      await expect(divider).toHaveCSS("border-top-color", borderColor);
    });
  }
}

test("empty workspaces retain deployment navigation and New opens setup", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page, false);
  await page.goto("/admin/operations");
  await page.getByRole("button", { name: "Open navigation" }).click();
  const sheet = page.getByRole("dialog", { name: "Navigation", exact: true });
  await expect(
    sheet.getByRole("link", { name: "Overview", exact: true }),
  ).toHaveCount(0);
  await expect(
    sheet.getByRole("link", { name: "Operations", exact: true }),
  ).toBeVisible();
  await expect(
    sheet.getByRole("link", { name: "Runtime logs", exact: true }),
  ).toHaveAttribute("href", "/admin/logs");
  await sheet.getByRole("button", { name: /Account menu for/ }).click();
  const popup = sheet.getByRole("region", { name: "Account menu" });
  const global = popup.getByRole("navigation", { name: "Global" });
  await expect(
    global.getByRole("link", { name: "Model settings" }),
  ).toBeVisible();
  await expect(global.getByRole("link", { name: "Site domain" })).toBeVisible();
  await expect(popup.getByText("GLOBAL", { exact: true })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(
    sheet.getByRole("menu", { name: "Workspaces" }).getByRole("separator"),
  ).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("mobile-empty-workspaces.png"),
  });
  await sheet.getByRole("menuitem", { name: "New workspace" }).click();
  await expect(page).toHaveURL(/\/setup\?new=1/);
  await expect(sheet).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toHaveCount(0);
  await expect(page.locator(".app-version")).toHaveCSS("position", "static");
});

test("desktop keeps the persistent sidebar and bottom-right version", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixture(page);
  await page.goto("/admin/operations");
  await expect(page.locator("aside")).toBeVisible();
  await expect(page.locator("aside .brand")).toHaveText("Telo");
  const activeNav = page.locator("nav a.active");
  await expect(activeNav).toHaveCount(1);
  expect(
    await activeNav.evaluate((el) => ({
      before: getComputedStyle(el, "::before").content,
      after: getComputedStyle(el, "::after").content,
    })),
  ).toEqual({ before: "none", after: "none" });
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toHaveCount(0);
  expect((await page.locator("main").boundingBox())?.x).toBe(248);
  expect((await page.locator(".app-version").boundingBox())?.y).toBeGreaterThan(
    850,
  );
  await page.screenshot({
    path: info.outputPath("desktop.png"),
    fullPage: true,
  });
});

for (const width of [1280, 390]) {
  test(`navigation remains usable during page loading and failure at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await fixture(page);
    let held: Route | undefined;
    await page.route("**/api/admin/operator/health", (route) => {
      held = route;
    });
    await page.goto("/admin/operations");
    await expect.poll(() => !!held).toBe(true);
    await expect(
      page.getByRole("heading", { name: "Operations", exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("page-loading.png") });
    await held?.fulfill({
      status: 503,
      json: { error: "Health check unavailable" },
    });
    await expect(page.getByRole("alert")).toContainText(
      "Health check unavailable",
    );
    await page.screenshot({ path: info.outputPath("page-error.png") });
    if (width <= 800)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .locator("aside")
      .getByRole("link", { name: "Runtime logs", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Runtime logs", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "Navigation", exact: true }),
    ).toHaveCount(0);
  });
}

test("workspace selection stays in the URL path across navigation, refresh, and legacy redirects", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixture(page);
  await page.goto("/admin/overview");
  await expect(page).toHaveURL(/\/admin\/workspaces\/one\/overview$/);

  const picker = page.getByRole("button", { name: "Workspace", exact: true });
  await expect(picker).toContainText("Main workspace");
  await picker.click();
  await page.getByRole("menuitemradio", { name: "Second workspace" }).click();
  await expect(page).toHaveURL(/\/admin\/workspaces\/two\/overview$/);
  await expect(picker).toContainText("Second workspace");

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/workspaces\/two\/settings$/);
  await expect(picker).toContainText("Second workspace");

  await page.reload();
  await expect(page).toHaveURL(/\/admin\/workspaces\/two\/settings$/);
  await expect(picker).toContainText("Second workspace");

  await page.getByRole("link", { name: "Operations", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/workspaces\/two\/operations$/);
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/workspaces\/two\/overview$/);

  // Legacy query-param URL canonicalizes into the path while preserving query/hash
  await page.goto("/admin/threads?workspace=two&offset=25#latest");
  await expect(page).toHaveURL(
    /\/admin\/workspaces\/two\/threads\?offset=25#latest$/,
  );
  await expect(picker).toContainText("Second workspace");

  // Switching workspace on a detail page returns to the collection view
  await page.goto("/admin/workspaces/one/threads/thread-1?listOffset=25");
  await picker.click();
  await page.getByRole("menuitemradio", { name: "Second workspace" }).click();
  await expect(page).toHaveURL(/\/admin\/workspaces\/two\/threads$/);

  // Unknown workspace ID in path falls back to the first authorized workspace
  await page.goto("/admin/workspaces/missing-workspace/settings");
  await expect(page).toHaveURL(/\/admin\/workspaces\/one\/overview$/);
  await expect(picker).toContainText("Main workspace");
});
