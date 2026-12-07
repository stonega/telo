import { expect, type Page, test } from "@playwright/test";
import { workspacePath } from "../../src/admin/paths.ts";
import { settingsSchema } from "../../src/domain.ts";
import type {
  TranscriptionCatalog,
  TranscriptionType,
} from "../../src/transcription/config.ts";
import { expectTopRightAction } from "./card-layout.ts";

const workspace = "d2ce2eab-3b09-4e8e-858e-75c20d832517";
const modelProviderId = "11111111-1111-4111-8111-111111111111";

async function fixture(page: Page, operator = true) {
  let version = 1;
  let chatRevision = 1;
  let transcriptionProviderId: string | null = null;
  const providers: TranscriptionCatalog["providers"] = [];
  const controls = {
    pending: Promise.resolve(),
    saveError: "",
  };

  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();

    if (path === "/api/admin/operator/transcription-providers") {
      if (method === "GET") {
        return route.fulfill({ json: { version, providers } });
      }
      if (method === "PUT") {
        await controls.pending;
        if (controls.saveError) {
          return route.fulfill({
            status: 409,
            json: { error: controls.saveError },
          });
        }
        const body = route.request().postDataJSON() as {
          id?: string;
          name: string;
          type: TranscriptionType;
          model?: string | null;
          apiKey?: string;
        };
        version++;
        const id =
          body.id ??
          `22222222-2222-4222-8222-${String(version).padStart(12, "0")}`;
        const existingIndex = providers.findIndex((p) => p.id === id);
        const record = {
          id,
          name: body.name,
          type: body.type,
          ...(body.model ? { model: body.model } : {}),
          version: (providers[existingIndex]?.version ?? 0) + 1,
          apiKeyConfigured: true,
        };
        if (existingIndex >= 0) providers[existingIndex] = record;
        else providers.push(record);
        return route.fulfill({ json: { version, providers } });
      }
    }

    if (
      path.startsWith("/api/admin/operator/transcription-providers/") &&
      method === "DELETE"
    ) {
      await controls.pending;
      const id = path.split("/").pop() ?? "";
      if (transcriptionProviderId === id) {
        return route.fulfill({
          status: 409,
          json: { error: "transcription_provider_in_use" },
        });
      }
      const idx = providers.findIndex((p) => p.id === id);
      if (idx >= 0) providers.splice(idx, 1);
      version++;
      return route.fulfill({ json: { version, providers } });
    }

    if (path === "/api/admin/operator/search-providers") {
      return route.fulfill({
        json: {
          version,
          providers: [
            {
              id: "duckduckgo",
              name: "DuckDuckGo (free)",
              type: "duckduckgo",
              version: 1,
              apiKeyConfigured: false,
              preset: true,
            },
          ],
        },
      });
    }

    if (path === "/api/admin/operator/model-providers") {
      return route.fulfill({
        json: {
          version,
          providers: [
            {
              id: modelProviderId,
              name: "Primary",
              baseUrl: "https://api.openai.com/v1",
              version: 1,
              models: ["gpt-4.1-mini"],
              fetchedAt: new Date().toISOString(),
              apiKeyConfigured: true,
            },
          ],
        },
      });
    }

    if (path === `/api/admin/workspaces/${workspace}/models`) {
      if (method === "PUT") {
        const body = route.request().postDataJSON() as {
          transcriptionProviderId?: string | null;
        };
        chatRevision++;
        transcriptionProviderId = body.transcriptionProviderId ?? null;
      }
      return route.fulfill({
        json: {
          version,
          revision: chatRevision,
          providers: [
            {
              id: modelProviderId,
              name: "Primary",
              baseUrl: "https://api.openai.com/v1",
              version: 1,
              models: ["gpt-4.1-mini"],
              fetchedAt: new Date().toISOString(),
              apiKeyConfigured: true,
            },
          ],
          selection: { providerId: modelProviderId, model: "gpt-4.1-mini" },
          searchProviderId: null,
          transcriptionProviderId,
          legacy: false,
          configured: true,
        },
      });
    }

    await route.fulfill({
      json:
        path === "/api/setup/status"
          ? { initialized: true }
          : path === "/api/admin/auth/session"
            ? {
                admin: { id: "fixture-admin", username: "fixture", operator },
                csrf: "test",
              }
            : path === "/api/admin/workspaces"
              ? [{ id: workspace, name: "Audio workspace" }]
              : path === `/api/admin/workspaces/${workspace}/settings`
                ? {
                    version: 1,
                    settings: settingsSchema.parse({
                      name: "Audio workspace",
                      timezone: "Asia/Taipei",
                    }),
                  }
                : { providers: [] },
    });
  });

  return {
    controls,
    openModel: () => page.goto(workspacePath(workspace, "model")),
    openBotSettings: () => page.goto(workspacePath(workspace, "settings/bot")),
    openSettings: () => page.goto(workspacePath(workspace, "settings")),
  };
}

async function choose(
  page: Page,
  scope: ReturnType<Page["getByRole"]>,
  label: string,
  option: string,
) {
  await scope.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("workspace settings do not load operator model controls for other admins", async ({
  page,
}) => {
  const f = await fixture(page, false);
  const modelRequests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/models") || path.startsWith("/api/admin/operator/"))
      modelRequests.push(path);
  });
  await f.openSettings();
  await expect(
    page.getByRole("region", { name: "Team", exact: true }),
  ).toContainText("Audio workspace");
  await expect(
    page.getByRole("region", { name: "Bot chat model" }),
  ).toHaveCount(0);
  expect(modelRequests).toEqual([]);
});

for (const width of [1280, 390]) {
  test(`Gemini is a separate opt-in transcription provider at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const f = await fixture(page);
    await f.openModel();
    const catalog = page.getByRole("region", {
      name: "Transcription providers",
    });
    await expect(catalog).toContainText("Gemini");
    await catalog
      .getByRole("button", { name: "New transcription provider" })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "New transcription provider",
    });
    await choose(page, dialog, "Transcription provider type", "Gemini");
    await expect(dialog.getByLabel("Model (optional)")).toHaveAttribute(
      "placeholder",
      "Default (gemini-3.5-transcribe)",
    );
    await expect(dialog.getByLabel("API key")).toHaveAttribute(
      "type",
      "password",
    );
    await dialog.getByLabel("Provider name").fill("Gemini Voice");
    await dialog.getByLabel("API key").fill("fixture-gemini-key");
    const save = dialog.getByRole("button", {
      name: "Save transcription provider",
    });
    f.controls.saveError = "version_conflict";
    await save.click();
    await expect(dialog.getByRole("alert")).toContainText("Settings changed");
    await expect(dialog.getByLabel("Provider name")).toHaveValue(
      "Gemini Voice",
    );
    f.controls.saveError = "";
    let finish = () => {};
    f.controls.pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const saved = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "PUT" &&
        new URL(response.url()).pathname ===
          "/api/admin/operator/transcription-providers",
    );
    try {
      await save.click();
      await expect(
        dialog.getByRole("button", { name: "Saving…" }),
      ).toBeDisabled();
      await expect(dialog).toBeVisible();
    } finally {
      finish();
    }
    await saved;
    await expect(dialog).toBeHidden();
    await expect(catalog).toContainText("Gemini · gemini-3.5-transcribe");
    await expect(catalog).not.toContainText("fixture-gemini-key");
    await expect(
      catalog.locator("form,input,select,[role=combobox]"),
    ).toHaveCount(0);
    await catalog.screenshot({
      path: test.info().outputPath(`gemini-catalog-${width}.png`),
    });

    await f.openBotSettings();
    const chat = page.getByRole("region", { name: "Bot chat model" });
    await expect(chat).toContainText("Disabled");
    await chat.getByRole("button", { name: "Edit chat model" }).click();
    const editor = page.getByRole("dialog", { name: "Edit chat model" });
    await choose(page, editor, "Transcription provider", "Gemini Voice");
    await editor.getByRole("button", { name: "Save chat model" }).click();
    await expect(editor).toBeHidden();
    await page.reload();
    await expect(chat).toContainText("Gemini Voice");
    await expect(chat).toContainText("gpt-4.1-mini");
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      await chat.screenshot({
        path: test.info().outputPath(`gemini-workspace-${width}-${theme}.png`),
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  });

  test(`Transcription provider management and workspace selection at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const f = await fixture(page);
    await f.openModel();

    const section = page.getByRole("region", {
      name: "Transcription providers",
    });
    await expect(section).toBeVisible();
    await expect(section.locator("input,select,textarea")).toHaveCount(0);
    await expect(section).toContainText("No transcription providers yet");

    const addButton = section.getByRole("button", {
      name: "New transcription provider",
    });
    await expectTopRightAction(section, addButton);

    // Create OpenAI transcription provider
    await addButton.click();
    const dialog = page.getByRole("dialog", {
      name: "New transcription provider",
    });
    await dialog.getByLabel("Provider name").fill("OpenAI Voice");
    await choose(page, dialog, "Transcription provider type", "OpenAI");
    await dialog.getByLabel("API key").fill("sk-stt-secret");
    await dialog
      .getByRole("button", { name: "Save transcription provider" })
      .click();
    await expect(dialog).toBeHidden();
    await expect(section).toContainText("OpenAI Voice");
    await expect(section).toContainText("OpenAI · gpt-4o-mini-transcribe");
    await expect(section).not.toContainText("sk-stt-secret");

    // Edit to Groq with custom model (error recovery + save)
    await section
      .getByRole("button", { name: "Edit transcription provider OpenAI Voice" })
      .click();
    const editDialog = page.getByRole("dialog", {
      name: "Edit transcription provider",
    });
    await editDialog.getByLabel("Provider name").fill("Groq Fast STT");
    await choose(page, editDialog, "Transcription provider type", "Groq");
    await editDialog.getByLabel("Model (optional)").fill("whisper-large-v3");
    await editDialog.getByLabel("API key").fill("gsk-new-secret");

    f.controls.saveError = "version_conflict";
    await editDialog
      .getByRole("button", { name: "Save transcription provider" })
      .click();
    await expect(editDialog.getByRole("alert")).toContainText(
      "Settings changed",
    );
    f.controls.saveError = "";
    await editDialog
      .getByRole("button", { name: "Save transcription provider" })
      .click();
    await expect(editDialog).toBeHidden();
    await expect(section).toContainText("Groq Fast STT");
    await expect(section).toContainText("Groq · whisper-large-v3");

    const chatCard = page.getByRole("region", { name: "Bot chat model" });
    await expect(chatCard).toHaveCount(0);
    await f.openBotSettings();
    await expect(section).toHaveCount(0);
    await expect(
      chatCard.locator("form,input,select,[role=combobox]"),
    ).toHaveCount(0);
    await expectTopRightAction(
      chatCard,
      chatCard.getByRole("button", { name: "Edit chat model" }),
    );
    await expect(chatCard).toContainText("Transcription provider");
    await expect(chatCard).toContainText("Disabled");
    await chatCard.getByRole("button", { name: "Edit chat model" }).click();
    const chatDialog = page.getByRole("dialog", { name: "Edit chat model" });
    await choose(page, chatDialog, "Transcription provider", "Groq Fast STT");
    await chatDialog.getByRole("button", { name: "Save chat model" }).click();
    await expect(chatDialog).toBeHidden();
    await expect(chatCard).toContainText("Groq Fast STT");
    await page.reload();
    await expect(chatCard).toContainText("Groq Fast STT");
    expect(
      await chatCard.evaluate((card) => {
        const style = getComputedStyle(card);
        const bottom = card.getBoundingClientRect().bottom;
        const last = card.lastElementChild?.getBoundingClientRect().bottom ?? 0;
        return (
          bottom -
          last -
          parseFloat(style.borderBottomWidth) -
          parseFloat(style.paddingBottom)
        );
      }),
    ).toBeCloseTo(0, 0);

    // Layout & theme checks (light + dark, zero horizontal overflow)
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      await page.screenshot({
        path: test
          .info()
          .outputPath(`model-transcription-${width}-${theme}.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }

    // Attempt to remove while in use shows in-dialog error
    await f.openModel();
    await section
      .getByRole("button", {
        name: "Remove transcription provider Groq Fast STT",
      })
      .click();
    const removeDialog = page.getByRole("dialog", {
      name: "Remove transcription provider",
    });
    await removeDialog.getByRole("button", { name: "Remove provider" }).click();
    await expect(removeDialog.getByRole("alert")).toContainText(
      "disable transcription in each chat model",
    );
    await removeDialog.getByRole("button", { name: "Cancel" }).click();

    // Disable on chat model, then remove succeeds
    await f.openBotSettings();
    await chatCard.getByRole("button", { name: "Edit chat model" }).click();
    const disableDialog = page.getByRole("dialog", { name: "Edit chat model" });
    await choose(page, disableDialog, "Transcription provider", "Disabled");
    await disableDialog
      .getByRole("button", { name: "Save chat model" })
      .click();
    await expect(disableDialog).toBeHidden();
    await expect(chatCard).toContainText("Disabled");
    await f.openModel();
    await section
      .getByRole("button", {
        name: "Remove transcription provider Groq Fast STT",
      })
      .click();
    await page
      .getByRole("dialog", { name: "Remove transcription provider" })
      .getByRole("button", { name: "Remove provider" })
      .click();
    await expect(section).toContainText("No transcription providers yet");

    // Legacy /admin/plugins/transcription redirects to /admin/model
    await page.goto(`/admin/plugins/transcription?workspace=${workspace}`);
    await expect(page).toHaveURL(
      new RegExp(`/admin/workspaces/${workspace}/model$`),
    );
  });
}
