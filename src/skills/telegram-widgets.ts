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

// Exact [description, body] pairs from the November 10, 11, 12 and 24 presets.
// Keep the old text out of the prompt and never match an edited copy by substring.
const previousInstructions = new Set([
  "58aaac9b98d045f24bbe37a352c6970bd7f522da395ca2785f926c9722728445",
  "54f133070688ec098d887734f3a1838a58d1a251952c8ff5cd2b6630ab2dd8a3",
  "9f0ebdd04b44ea0a4866ca1326d96a5de4d7d528b56113463fa7d3aee1d72fe5",
  "895fcc7e3bebced43835ebdb36fe6cfee575883c4f5e3f57e1f1fa0633228d68",
]);
const previousGuides = new Set([
  "9e392a4212530774e878067346347499d1c819c3362de71e4410bdfcdc4870f7",
  "5993e7d2416e8913857a5f470f0dff7e1ae0e5a29df3a8720b11fd48ad8141ef",
]);

function digest(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

/** Upgrade unchanged application-owned presets; existing pins stay immutable. */
function upgradeTelegramWidgetSkill(skill: Workspace["skills"][number]) {
  if (!skill.preset || skill.archived || skill.origin || skill.githubSource)
    return;
  const spec = telegramWidgetSpec();
  const { description, body, resources } = skill.draft;
  const guide = resources?.[0];
  if (
    isDeepStrictEqual(skill.draft, spec) ||
    !isDeepStrictEqual(skill.draft, skill.published.at(-1)) ||
    !isDeepStrictEqual(skill.draft, {
      ...spec,
      description,
      body,
      resources,
    }) ||
    !previousInstructions.has(digest(JSON.stringify([description, body]))) ||
    resources?.length !== 1 ||
    guide?.path !== "references/rendering.md" ||
    (guide.body !== rendering && !previousGuides.has(digest(guide.body)))
  )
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
