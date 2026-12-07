import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import type {
  OverviewMetrics,
  OverviewResponse,
} from "../src/admin/overview.ts";
import { workspacePath, workspaceSettingsPaths } from "../src/admin/paths.ts";
import type { Session } from "../src/domain.ts";
import { Action, Notice, Page } from "./admin-shared.tsx";
import { Skeleton } from "./skeleton.tsx";

export function formatOverviewStatSub(
  key: string,
  metrics?: OverviewMetrics,
  runsCount?: number,
): string | null {
  if (!metrics) return null;
  if (key === "members") {
    const groups = `${metrics.activeGroups} active ${metrics.activeGroups === 1 ? "group" : "groups"}`;
    return metrics.pendingAccessRequests > 0
      ? `${groups} · ${metrics.pendingAccessRequests} pending`
      : groups;
  }
  if (key === "threads") {
    const active7d = `${metrics.threads7d} active in 7d`;
    return runsCount !== undefined
      ? `${active7d} · ${runsCount} ${runsCount === 1 ? "run" : "runs"}`
      : active7d;
  }
  if (key === "workflows") {
    const active = `${metrics.activeWorkflows} active`;
    const skills = `${metrics.enabledSkills} ${metrics.enabledSkills === 1 ? "skill" : "skills"}`;
    return metrics.autoSkills > 0
      ? `${active} · ${skills} (${metrics.autoSkills} auto)`
      : `${active} · ${skills}`;
  }
  if (key === "codingTasks" && metrics.coding) {
    const { active, review, codexCount, antigravityCount } = metrics.coding;
    const statusPart = `${active} active · ${review} in review`;
    if (codexCount > 0 && antigravityCount > 0) {
      return `${statusPart} · Codex + Agy`;
    }
    return statusPart;
  }
  return null;
}

export function showsOverviewCodingTasks(
  admin: Session["admin"],
  data?: Partial<OverviewResponse>,
) {
  return (
    data?.counts?.codingTasks !== undefined ||
    (admin.operator && !admin.telegramId)
  );
}

export function OverviewLayout({
  id,
  admin,
  data,
  loading,
  error,
  onRetry,
  capabilities,
  children,
}: {
  id: string;
  admin: Session["admin"];
  data?: Partial<OverviewResponse>;
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  capabilities?: ReactNode;
  children?: ReactNode;
}) {
  const counts = {
    members: data?.counts?.members,
    threads: data?.counts?.threads,
    workflows: data?.counts?.workflows,
    ...(showsOverviewCodingTasks(admin, data)
      ? { codingTasks: data?.counts?.codingTasks }
      : {}),
  };

  return (
    <Page
      title="Your team, in view"
      description="A shared assistant with explicit permissions and a traceable history."
      actions={
        error &&
        onRetry && (
          <Action loading={loading} onClick={async () => onRetry()}>
            Try again
          </Action>
        )
      }
    >
      {error && <Notice error>{error}</Notice>}
      <section
        className="stats"
        aria-label="Workspace counts"
        aria-busy={loading}
      >
        {Object.entries(counts).map(([key, value]) => {
          const sub = formatOverviewStatSub(
            key,
            data?.metrics,
            data?.counts?.runs,
          );
          return (
            <NavLink
              key={key}
              to={workspacePath(
                id,
                key === "codingTasks" ? "plugins/codex" : key,
                key === "codingTasks" ? { hash: "coding-tasks" } : undefined,
              )}
              aria-label={`${value !== undefined ? `${value} ` : loading ? "" : "Unavailable "}${key === "codingTasks" ? "coding tasks" : key}. View details`}
            >
              <strong>
                {value ?? (loading ? <Skeleton width="64px" /> : "—")}
              </strong>
              <span>{key === "codingTasks" ? "Coding tasks" : key}</span>
              {(sub || (loading && !data)) && (
                <small className="stat-sub" aria-hidden="true">
                  {sub ?? <Skeleton width="75%" />}
                </small>
              )}
            </NavLink>
          );
        })}
      </section>
      {(data?.connections || (!data && admin.operator)) && (
        <section
          className={`overview-connections${data?.setup ? " has-capabilities" : ""}`}
          aria-label="Connections"
        >
          <section
            className="card overview-connection-card"
            aria-label="Telegram bot"
            aria-busy={loading}
          >
            <div className="row overview-connection-heading">
              <h2>Telegram bot</h2>
              {data?.connections ? (
                <span
                  className={`pill${data.connections.bot.configured ? " good" : ""}`}
                >
                  {data.connections.bot.configured
                    ? "Configured"
                    : "Not configured"}
                </span>
              ) : loading ? (
                <Skeleton width="7em" />
              ) : null}
            </div>
            <p>
              {!data?.connections ? (
                loading ? (
                  <Skeleton width="65%" />
                ) : (
                  "Unavailable"
                )
              ) : data.connections.bot.configured &&
                data.connections.bot.username ? (
                <a
                  href={`https://t.me/${encodeURIComponent(data.connections.bot.username)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  @{data.connections.bot.username}
                </a>
              ) : (
                "Connect a Telegram bot to use this workspace in chat."
              )}
            </p>
            {data?.connections && !loading && !error ? (
              <Link
                className="button-link"
                to={workspacePath(id, workspaceSettingsPaths.bot)}
              >
                Manage bot
              </Link>
            ) : (
              <button type="button" disabled>
                Manage bot
              </button>
            )}
          </section>
          <section
            className="card overview-connection-card"
            aria-label="GitHub"
            aria-busy={loading}
          >
            <div className="row overview-connection-heading">
              <h2>GitHub</h2>
              {data?.connections ? (
                <span
                  className={`pill${data.connections.github.connected ? " good" : ""}`}
                >
                  {data.connections.github.connected
                    ? "Connected"
                    : "Not connected"}
                </span>
              ) : loading ? (
                <Skeleton width="7em" />
              ) : null}
            </div>
            <p>
              {!data?.connections ? (
                loading ? (
                  <Skeleton width="65%" />
                ) : (
                  "Unavailable"
                )
              ) : data.connections.github.connected ? (
                <>
                  {data.connections.github.account ? (
                    <a
                      href={`https://github.com/${encodeURIComponent(data.connections.github.account)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {data.connections.github.account}
                    </a>
                  ) : (
                    "GitHub App"
                  )}
                  {` · ${data.connections.github.repositories} ${data.connections.github.repositories === 1 ? "repository" : "repositories"}`}
                </>
              ) : (
                "Connect a GitHub App to grant repository access."
              )}
            </p>
            {data?.connections && !loading && !error ? (
              <Link
                className="button-link"
                to={workspacePath(id, workspaceSettingsPaths.github)}
              >
                Manage GitHub
              </Link>
            ) : (
              <button type="button" disabled>
                Manage GitHub
              </button>
            )}
          </section>
          {capabilities}
        </section>
      )}
      {children}
    </Page>
  );
}
