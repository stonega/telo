import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { parse } from "yaml";
import { skillSchema, type Workspace } from "../domain.ts";

// The build copies these bundled instructions beside backend entrypoints.
const markdown = readFileSync(
  new URL("./telegram-widgets/SKILL.md", import.meta.url),
  "utf8",
);
const rendering = readFileSync(
  new URL("./telegram-widgets/references/rendering.md", import.meta.url),
  "utf8",
);
export function telegramWidgetSpec() {
  const [, header = "", body = ""] =
    /^---\n([\s\S]+?)\n---\n([\s\S]+)$/.exec(markdown) ?? [];
  const metadata = parse(header);
  return skillSchema.parse({
    slug: metadata.name,
    name: "Telegram widgets",
    description: metadata.description,
    body: body.trim(),
    tools: metadata["allowed-tools"].split(/\s+/),
    settings: { sections: "Follow the user's requested format", maxWords: 400 },
    resources: [{ path: "references/rendering.md", body: rendering }],
  });
}
const PREVIOUS_RENDERING_SHA256 =
  "9e392a4212530774e878067346347499d1c819c3362de71e4410bdfcdc4870f7";

function isKnownRenderingResource(
  resources: Workspace["skills"][number]["draft"]["resources"],
) {
  if (resources?.length !== 1) return false;
  const [resource] = resources;
  if (resource?.path !== "references/rendering.md") return false;
  if (resource.body === rendering) return true;
  return (
    createHash("sha256").update(resource.body).digest("hex") ===
    PREVIOUS_RENDERING_SHA256
  );
}

/** Upgrade unchanged application-owned presets; existing pins stay immutable. */
function upgradeTelegramWidgetSkill(skill: Workspace["skills"][number]) {
  const description =
    "Create interactive charts, comparisons and calculators inside private Telegram messages.";
  const body =
    "Read [the rendering guide](references/rendering.md) with load_skill and this skill's id before creating a widget. Follow its limits and example; send HTML and a useful caption with send_telegram_widget.";
  if (!skill.preset || skill.archived || skill.origin || skill.githubSource)
    return;
  const spec = telegramWidgetSpec();
  if (
    isDeepStrictEqual(skill.draft, spec) ||
    !isDeepStrictEqual(skill.draft, skill.published.at(-1)) ||
    !isKnownRenderingResource(skill.draft.resources)
  )
    return;
  const scheduledBody = spec.body.replace(
    "Follow its limits, visual design guideline and example;",
    "Follow its limits and example;",
  );
  const previous = [
    { ...spec, resources: skill.draft.resources, description, body },
    {
      ...spec,
      resources: skill.draft.resources,
      body: scheduledBody.replace(
        "Widgets are available in private conversations and scheduled private answers, including private Topics; groups use text.",
        "Widgets are available only in ordinary private conversations, including private Topics; groups and scheduled answers use text.",
      ),
    },
    { ...spec, resources: skill.draft.resources, body: scheduledBody },
    { ...spec, resources: skill.draft.resources },
  ];
  if (!previous.some((original) => isDeepStrictEqual(skill.draft, original)))
    return;
  skill.draft = spec;
  skill.published.push(structuredClone(spec));
  skill.version++;
}

/** Existing tenants get the preset and approved updates while preserving disablement. */
export function ensureTelegramWidgetSkill(
  w: Pick<Workspace, "id" | "deletion" | "skills">,
) {
  if (w.deletion) return;
  const existing = w.skills.find((s) => s.draft.slug === "telegram-widgets");
  if (existing) {
    upgradeTelegramWidgetSkill(existing);
    return;
  }
  if (w.skills.length >= 100) return;
  const spec = telegramWidgetSpec();
  const hash = createHash("sha256")
    .update(`telo:telegram-widgets:${w.id}`)
    .digest("hex");
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  w.skills.push({
    id,
    preset: true,
    version: 1,
    enabled: true,
    archived: false,
    published: [spec],
    draft: spec,
    tests: [],
  });
}
