import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { workspacePath, workspaceSettingsPaths } from "../src/admin/paths.ts";
import { Page } from "./admin-shared.tsx";

export type SettingsCategory = keyof typeof workspaceSettingsPaths;

const categories = {
  workspace: {
    label: "Workspace",
    description: "Manage team configuration, budgets and workspace activity.",
  },
  bot: {
    label: "Bot",
    description:
      "Manage your Telegram connection, bot behavior and chat model.",
  },
  github: {
    label: "GitHub",
    description:
      "Manage your GitHub App and the repositories this workspace can access.",
  },
} satisfies Record<SettingsCategory, { label: string; description: string }>;

export function SettingsLayout({
  id,
  category,
  operator,
  children,
}: {
  id: string;
  category: SettingsCategory;
  operator: boolean;
  children: ReactNode;
}) {
  return (
    <Page
      title="Workspace settings"
      description={categories[category].description}
    >
      <nav className="settings-categories" aria-label="Settings categories">
        {(["workspace", "bot", "github"] as const).map((item) =>
          item === "workspace" || operator ? (
            <NavLink
              key={item}
              end
              to={workspacePath(id, workspaceSettingsPaths[item])}
            >
              {categories[item].label}
            </NavLink>
          ) : null,
        )}
      </nav>
      {category === "workspace" || operator ? (
        children
      ) : (
        <section className="card">
          <h2>Operator access required</h2>
          <p className="muted">
            Only deployment operators can manage{" "}
            {categories[category].label === "Bot"
              ? "Telegram bots"
              : "GitHub connections"}
            .
          </p>
        </section>
      )}
    </Page>
  );
}
