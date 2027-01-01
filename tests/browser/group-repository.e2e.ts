import { expect, type Page, type Route, test } from "@playwright/test";
import type { GroupRepository } from "../../src/domain.ts";

const workspaceId = "b6e6d846-06b0-46ee-ac0c-47b617d17dcc";
type Settings = {
  revision: number;
  repositoryIds?: number[];
  delegateAdmins?: boolean;
  groupRule?: string;
};
async function fixture(page: Page) {
  const state = {
    revision: 0,
    binding: undefined as GroupRepository | undefined,
    available: true,
    empty: false,
    loadPending: false,
    loadFailed: false,
    savePending: false,
    saveFailed: false,
    pending: [] as Route[],
    writes: [] as Settings[],
    delegateAdmins: false,
    groupRule: "",
  };
  const repositories = [
    { id: 1, full_name: "example/product", private: false },
    { id: 2, full_name: "example/website", private: true },
  ];
  const model = () => ({
    revision: state.revision,
    binding: state.binding,
    delegateAdmins: state.delegateAdmins,
    groupRule: state.groupRule,
    available: state.available,
    repositories: state.empty ? [] : repositories,
  });
  const save = (input: Settings) => {
    state.delegateAdmins = !!input.delegateAdmins;
    state.groupRule = input.groupRule ?? "";
    state.revision++;
    if (!input.repositoryIds) return;
    state.binding = !input.repositoryIds.length
      ? undefined
      : {
          revision: state.revision,
          repositories: input.repositoryIds.map((id) => ({
            repositoryId: id,
            repositoryRevision: 0,
            full_name:
              repositories.find((r) => r.id === id)?.full_name ?? "missing",
          })),
          botId: "999",
          installationId: 7,
          connectionRevision: 1,
          savedBy: "101",
          savedAt: new Date().toISOString(),
        };
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/repository")) {
      if (route.request().method() === "PUT") {
        const input = route.request().postDataJSON();
        state.writes.push(input);
        if (state.savePending) {
          state.pending.push(route);
          return;
        }
        if (state.saveFailed) {
          await route.fulfill({
            status: 409,
            json: { error: "version_conflict" },
          });
          return;
        }
        save(input);
        await route.fulfill({ json: { ok: true } });
      } else if (state.loadPending) state.pending.push(route);
      else if (state.loadFailed)
        await route.fulfill({ status: 503, json: { error: "unavailable" } });
      else await route.fulfill({ json: model() });
      return;
    }
    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: { id: "operator", username: "Admin", operator: true },
                csrf: "fixture-csrf",
              }
            : path === "/api/admin/workspaces"
              ? [{ id: workspaceId, name: "Feedback team" }]
              : path.endsWith("/chats")
                ? {
                    items: [
                      {
                        id: "-100100",
                        title: "Product feedback",
                        active: true,
                        collection: true,
                        visibleAll: true,
                        repository: state.binding,
                        delegateAdmins: state.delegateAdmins,
                        groupRule: state.groupRule
                          ? { body: state.groupRule }
                          : undefined,
                        repositoryRevision: state.revision,
                      },
                    ],
                  }
                : path.endsWith("/members")
                  ? { items: [], total: 0, version: 1 }
                  : path.endsWith("/access-requests")
                    ? { items: [], version: 1 }
                    : {},
    });
  });
  return { ...state, state, model, save };
}
const editor = (page: Page) =>
  page.getByRole("dialog", { name: "Edit group", exact: true });
async function open(page: Page) {
  await page.goto(`/admin/members?workspace=${workspaceId}`);
  await page.getByRole("button", { name: "Edit Product feedback" }).click();
  return editor(page);
}

for (const width of [1280, 390]) {
  for (const theme of ["light", "dark"]) {
    test(`group repository summary, modal selection, pending/error and removal at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript(
        (theme) => localStorage.setItem("telo.theme", theme),
        theme,
      );
      const { state, save } = await fixture(page);
      const dialog = await open(page);
      const form = dialog.getByRole("form", { name: "Group settings" });
      const picker = form.getByRole("checkbox", { name: "example/product" });
      await expect(form.getByRole("combobox")).toHaveCount(0);
      await expect(picker).not.toBeChecked();
      await form.getByLabel("Search repositories").fill("product");
      await page.keyboard.press("Tab");
      await expect(picker).toBeFocused();
      await page.keyboard.press("Space");
      await expect(picker).toBeChecked();
      await expect(dialog).toContainText("verified GitHub write access");
      state.saveFailed = true;
      await form
        .getByRole("button", { name: "Save changes", exact: true })
        .click();
      await expect(form.getByRole("alert")).toContainText("settings changed");
      await expect(picker).toBeChecked();
      await dialog
        .getByRole("heading", { name: "Edit group", exact: true })
        .scrollIntoViewIfNeeded();
      await dialog.screenshot({
        path: test.info().outputPath("binding-error-top.png"),
      });
      await form
        .getByRole("button", { name: "Save changes", exact: true })
        .scrollIntoViewIfNeeded();
      await dialog.screenshot({
        path: test.info().outputPath("binding-error.png"),
      });
      state.saveFailed = false;
      state.savePending = true;
      await form
        .getByRole("button", { name: "Save changes", exact: true })
        .click();
      await expect.poll(() => state.pending.length).toBe(1);
      await expect(
        form.getByRole("button", { name: "Saving…" }),
      ).toBeDisabled();
      await expect(
        dialog.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeDisabled();
      await expect(
        dialog.getByRole("button", { name: "Unlink group" }),
      ).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeVisible();
      await dialog.screenshot({
        path: test.info().outputPath("binding-pending.png"),
      });
      expect(state.writes).toHaveLength(2);
      const pending = state.pending.shift();
      save(state.writes[1] ?? { revision: 0, repositoryIds: [1] });
      await pending?.fulfill({ json: { ok: true } });
      state.savePending = false;
      await expect(dialog).toHaveCount(0);
      const groups = page.getByRole("region", { name: "Groups", exact: true });
      await expect(groups).toContainText("example/product");
      await expect(groups.locator("input, select, textarea")).toHaveCount(0);
      await expect(
        groups.getByRole("button", { name: "Edit Product feedback" }),
      ).toBeFocused();
      await groups
        .getByRole("region", { name: "Group access table" })
        .evaluate((element) => {
          element.scrollLeft = 0;
        });
      await groups.screenshot({
        path: test.info().outputPath("binding-saved.png"),
      });
      await groups
        .getByRole("button", { name: "Edit Product feedback" })
        .click();
      await expect(picker).toBeChecked();
      await picker.uncheck();
      await form
        .getByRole("button", { name: "Save changes", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(groups).not.toContainText("example/product");
      expect(state.writes.at(-1)).toMatchObject({
        revision: 1,
        repositoryIds: [],
      });
      await groups
        .getByRole("button", { name: "Edit Product feedback" })
        .click();
      await expect(picker).not.toBeChecked();
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  }
  test(`group repository loading, failed load, empty and unavailable binding at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    const { state, model, save } = await fixture(page);
    state.loadPending = true;
    const dialog = await open(page);
    const form = dialog.getByRole("form", { name: "Group settings" });
    await expect(form.getByLabel("Saved group settings")).toBeVisible();
    await expect(form.getByLabel("Default group instruction")).toBeDisabled();
    await dialog.screenshot({
      path: test.info().outputPath("binding-loading.png"),
    });
    await expect(
      form.getByRole("button", { name: "Save changes", exact: true }),
    ).toBeDisabled();
    await expect.poll(() => state.pending.length).toBe(1);
    await state.pending
      .shift()
      ?.fulfill({ status: 503, json: { error: "unavailable" } });
    await expect(form.getByRole("alert")).toContainText("Could not load");
    await form.getByRole("alert").scrollIntoViewIfNeeded();
    await dialog.screenshot({
      path: test.info().outputPath("binding-load-failed.png"),
    });
    state.loadPending = false;
    state.empty = true;
    await form.getByRole("button", { name: "Reload saved settings" }).click();
    await expect(form).toContainText("No active repositories");
    await dialog.screenshot({
      path: test.info().outputPath("binding-empty.png"),
    });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    save({ revision: 0, repositoryIds: [9] });
    state.available = false;
    state.loadPending = true;
    await page.getByRole("button", { name: "Edit Product feedback" }).click();
    await expect.poll(() => state.pending.length).toBe(1);
    await state.pending.shift()?.fulfill({ json: model() });
    await expect(form).toContainText("saved binding is unavailable");
    await form
      .getByRole("checkbox", { name: /unavailable/ })
      .scrollIntoViewIfNeeded();
    await dialog.screenshot({
      path: test.info().outputPath("binding-unavailable.png"),
    });
    await form
      .getByLabel("Default group instruction")
      .fill("Keep answers short.");
    await expect(
      form.getByRole("button", { name: "Save changes" }),
    ).toBeEnabled();
    const unavailable = form.getByRole("checkbox", { name: /unavailable/ });
    await unavailable.click();
    await expect(unavailable).toHaveCount(0);
    await form
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    expect(state.writes.at(-1)).toMatchObject({
      repositoryIds: [],
      groupRule: "Keep answers short.",
    });
  });
}

for (const width of [1280, 390]) {
  test(`multiple group repositories and delegated controls at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { state, save } = await fixture(page);
    save({ revision: 0, repositoryIds: [1] });
    const dialog = await open(page);
    const extra = dialog.getByRole("checkbox", { name: "example/website" });
    await expect(dialog).toContainText(
      "Everyone in the group can see the replies",
    );
    await extra.check();
    await dialog.getByLabel("Search repositories").fill("product");
    await expect(extra).toHaveCount(0);
    await dialog.getByLabel("Search repositories").clear();
    await expect(extra).toBeChecked();
    await dialog.getByRole("switch").check();
    await dialog
      .getByLabel("Default group instruction")
      .fill("Answer in French.");
    const submit = dialog.getByRole("button", { name: "Save changes" });
    await submit.scrollIntoViewIfNeeded();
    await dialog.screenshot({ path: test.info().outputPath("multiple.png") });
    await submit.click();
    await expect(dialog).toHaveCount(0);
    expect(state.writes[0]).toEqual({
      revision: 1,
      repositoryIds: [1, 2],
      delegateAdmins: true,
      groupRule: "Answer in French.",
    });
    const groups = page.getByRole("region", { name: "Groups", exact: true });
    await expect(groups).toContainText("Repositories (2)");
    await expect(groups).not.toContainText("Default repository");
    await expect(groups).toContainText("example/product");
    await expect(groups).toContainText("Default group instruction set");
    await expect(groups).toContainText("example/website");
    await expect(groups).toContainText("Telegram admin controls enabled");
    await groups
      .getByRole("region", { name: "Group access table" })
      .evaluate((element) => {
        element.scrollLeft = 0;
      });
    await groups.screenshot({
      path: test.info().outputPath("multiple-saved.png"),
    });
    await groups.getByRole("button", { name: "Edit Product feedback" }).click();
    await expect(extra).toBeChecked();
    await expect(dialog.getByRole("switch")).toBeChecked();
    await expect(dialog.getByLabel("Default group instruction")).toHaveValue(
      "Answer in French.",
    );
    await dialog.getByRole("checkbox", { name: "example/product" }).uncheck();
    await expect(extra).toBeChecked();
    await submit.click();
    await expect(dialog).toHaveCount(0);
    expect(state.writes[1]).toMatchObject({ repositoryIds: [2] });
  });
}

for (const width of [1280, 390]) {
  test(`admin edits and clears the default instruction without connected repositories at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { state } = await fixture(page);
    state.empty = true;
    const dialog = await open(page);
    const rule = dialog.getByLabel("Default group instruction");
    const submit = dialog.getByRole("button", { name: "Save changes" });
    const edit = page.getByRole("button", { name: "Edit Product feedback" });
    const summary = page.getByText("Default group instruction set", {
      exact: true,
    });
    await rule.fill("Answer briefly.");
    await dialog.screenshot({
      path: test.info().outputPath("instruction.png"),
    });
    await submit.click();
    await expect(summary).toBeVisible();
    expect(state.writes[0]).not.toHaveProperty("repositoryIds");
    await edit.click();
    await expect(rule).toHaveValue("Answer briefly.");
    await rule.fill("Answer in French.");
    await submit.click();
    await expect(dialog).toHaveCount(0);
    await edit.click();
    await expect(rule).toHaveValue("Answer in French.");
    await rule.clear();
    await submit.click();
    await expect(dialog).toHaveCount(0);
    await expect(summary).toHaveCount(0);
    await edit.click();
    await expect(rule).toHaveValue("");
    expect(state.writes.map((s) => s.groupRule)).toEqual([
      "Answer briefly.",
      "Answer in French.",
      "",
    ]);
  });
}
