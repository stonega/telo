import {
  type KeyboardEvent,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { Check } from "reicon-react";
import {
  adminPath,
  isDeploymentSubpath,
  parseAdminPath,
  workspacePath,
  workspaceSettingsPaths,
  workspaceSwitchSubpath,
} from "../src/admin/paths.ts";
import type { Session } from "../src/domain.ts";
import {
  Action,
  ApiError,
  api,
  Notice,
  Page,
  type Progress,
  sessionEvents,
  setCsrf,
} from "./admin-shared.tsx";
import { ApplicationUpdate } from "./application-update.tsx";
import { OverviewLayout } from "./overview-layout.tsx";
import { Auth } from "./pages/auth-setup.tsx";
import { SettingsLayout } from "./settings-layout.tsx";
import { Sidebar } from "./sidebar.tsx";
import { SkeletonRows } from "./skeleton.tsx";
import { ThemeSwitch } from "./theme-switch.tsx";
import { ToastProvider } from "./toast.tsx";
import "./style.css";

const AuthNetwork = lazy(() =>
  import("./auth-network.tsx").then((m) => ({ default: m.AuthNetwork })),
);
const GitHubPopupCallback = lazy(() =>
  import("./github-registration.tsx").then((m) => ({
    default: m.GitHubPopupCallback,
  })),
);
const RuntimeLogs = lazy(() =>
  import("./logs.tsx").then((m) => ({ default: m.RuntimeLogs })),
);
const ModelSettings = lazy(() =>
  import("./pages/auth-setup.tsx").then((m) => ({ default: m.ModelSettings })),
);
const Setup = lazy(() =>
  import("./pages/auth-setup.tsx").then((m) => ({ default: m.Setup })),
);
const Operations = lazy(() =>
  import("./pages/operations.tsx").then((m) => ({ default: m.Operations })),
);
const WorkspacePage = lazy(() =>
  import("./pages/overview-settings.tsx").then((m) => ({
    default: m.WorkspacePage,
  })),
);
const BotSettings = lazy(() =>
  import("./pages/bot-settings.tsx").then((m) => ({ default: m.BotSettings })),
);
const GitHubSettings = lazy(() =>
  import("./github.tsx").then((m) => ({ default: m.GitHubSettings })),
);
const RunDetailRoute = lazy(() =>
  import("./pages/runs-privacy.tsx").then((m) => ({
    default: m.RunDetailRoute,
  })),
);
const ThreadDetailRoute = lazy(() =>
  import("./pages/runs-privacy.tsx").then((m) => ({
    default: m.ThreadDetailRoute,
  })),
);
const WorkflowDetailRoute = lazy(() =>
  import("./pages/workflows-skills.tsx").then((m) => ({
    default: m.WorkflowDetailRoute,
  })),
);
const PackageDetail = lazy(() =>
  import("./plugin-packages.tsx").then((m) => ({ default: m.PackageDetail })),
);
const Plugins = lazy(() =>
  import("./plugins.tsx").then((m) => ({ default: m.Plugins })),
);
const SelfCheck = lazy(() =>
  import("./self-check.tsx").then((m) => ({ default: m.SelfCheck })),
);
const SiteDomain = lazy(() =>
  import("./site-domain.tsx").then((m) => ({ default: m.SiteDomain })),
);

function WorkspaceOverview({
  id,
  admin,
}: {
  id: string;
  admin: Session["admin"];
}) {
  return (
    <Suspense fallback={<OverviewLayout id={id} admin={admin} loading />}>
      <WorkspacePage id={id} resource="overview" admin={admin} />
    </Suspense>
  );
}

function sameWorkspaces(
  a: { id: string; name: string }[],
  b: { id: string; name: string }[],
) {
  return (
    a.length === b.length &&
    a.every((item, i) => item.id === b[i]?.id && item.name === b[i]?.name)
  );
}

function WorkspacePicker({
  workspaces,
  chosen,
  operator,
  onSelect,
  onCreate,
}: {
  workspaces: { id: string; name: string }[];
  chosen: string;
  operator: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusOnOpen = useRef<"first" | "last" | null>(null);
  const selected = workspaces.find((workspace) => workspace.id === chosen);
  const currentLabel =
    selected?.name ??
    (operator ? "No workspaces yet" : "Verify Telegram to continue");
  const items = useCallback(
    () =>
      Array.from(
        root.current?.querySelectorAll<HTMLButtonElement>(
          ".workspace-menu-item",
        ) ?? [],
      ),
    [],
  );
  useEffect(() => {
    if (!open) return;
    if (focusOnOpen.current) {
      const options = items();
      (focusOnOpen.current === "first" ? options[0] : options.at(-1))?.focus();
      focusOnOpen.current = null;
    }
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open, items]);
  const handleMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        focusOnOpen.current = event.key === "ArrowDown" ? "first" : "last";
        setOpen(true);
        return;
      }
      const options = items();
      const index = options.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      const next =
        index < 0
          ? event.key === "ArrowDown"
            ? 0
            : options.length - 1
          : (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) %
            options.length;
      options[next]?.focus();
    } else if (open && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      const options = items();
      (event.key === "Home" ? options[0] : options.at(-1))?.focus();
    }
  };
  return (
    <div className="workspace-picker">
      <span className="workspace-picker-label">Workspace</span>
      <div className="workspace-picker-control" ref={root}>
        <button
          ref={trigger}
          type="button"
          className="workspace-picker-trigger dropdown-trigger"
          aria-label="Workspace"
          aria-describedby="workspace-picker-current"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? "workspace-picker-menu" : undefined}
          disabled={!workspaces.length && !operator}
          onClick={() => {
            if (open) setOpen(false);
            else {
              focusOnOpen.current = "first";
              setOpen(true);
            }
          }}
          onKeyDown={handleMenuKeyDown}
        >
          <span id="workspace-picker-current">{currentLabel}</span>
        </button>
        {open && (
          <div
            id="workspace-picker-menu"
            className="workspace-picker-menu dropdown-menu"
            role="menu"
            aria-label="Workspaces"
            onKeyDown={handleMenuKeyDown}
          >
            {workspaces.map((workspace) => (
              <button
                key={workspace.id}
                type="button"
                className="workspace-menu-item dropdown-item"
                role="menuitemradio"
                aria-checked={workspace.id === chosen}
                data-workspace-id={workspace.id}
                onClick={() => {
                  setOpen(false);
                  onSelect(workspace.id);
                  trigger.current?.focus();
                }}
              >
                <span>{workspace.name}</span>
                {workspace.id === chosen && (
                  <span className="workspace-menu-check" aria-hidden="true">
                    <Check size={20} weight="Outline" color="currentColor" />
                  </span>
                )}
              </button>
            ))}
            {operator && (
              <>
                {workspaces.length > 0 && (
                  <hr className="workspace-menu-divider" />
                )}
                <button
                  type="button"
                  className="workspace-menu-item dropdown-item workspace-menu-create"
                  role="menuitem"
                  aria-label="New workspace"
                  onClick={() => {
                    trigger.current?.focus();
                    setOpen(false);
                    onCreate();
                  }}
                >
                  New
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function Shell() {
  const [current, setCurrent] = useState<Session>();
  const [initialized, setInitialized] = useState<boolean>();
  const [setupActive, setSetupActive] = useState<boolean>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [workspaces, setWorkspaces] = useState<{ id: string; name: string }[]>(
    [],
  );
  const location = useLocation();
  const navigate = useNavigate();
  const [locationParams] = useSearchParams();
  const parsedPath = parseAdminPath(location.pathname);
  const pathWorkspace = parsedPath?.workspaceId ?? null;
  const requestedWorkspace = locationParams.get("workspace");
  useEffect(() => {
    if (!current) return;
    const expire = () => {
      setCurrent(undefined);
      setWorkspace("");
      setWorkspaces([]);
      navigate("/admin", { replace: true });
    };
    sessionEvents.addEventListener("expired", expire);
    return () => sessionEvents.removeEventListener("expired", expire);
  }, [current, navigate]);
  useEffect(() => {
    if (pathWorkspace && workspaces.some((w) => w.id === pathWorkspace)) {
      setWorkspace(pathWorkspace);
    } else if (
      requestedWorkspace &&
      workspaces.some((w) => w.id === requestedWorkspace)
    ) {
      setWorkspace(requestedWorkspace);
    }
  }, [pathWorkspace, requestedWorkspace, workspaces]);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statusRes, sessionRes, workspacesRes] = await Promise.allSettled([
        api<{ initialized: boolean }>("/api/setup/status"),
        api<Session>("/api/admin/auth/session"),
        api<{ id: string; name: string }[]>("/api/admin/workspaces"),
      ]);
      if (statusRes.status === "rejected") throw statusRes.reason;
      setInitialized(statusRes.value.initialized);
      if (sessionRes.status === "rejected") {
        const e = sessionRes.reason;
        if (!(e instanceof ApiError) || e.status !== 401) throw e;
        setCurrent(undefined);
      } else {
        const s = sessionRes.value;
        const available =
          workspacesRes.status === "fulfilled"
            ? workspacesRes.value
            : await api<{ id: string; name: string }[]>(
                "/api/admin/workspaces",
              );
        setCsrf(s.csrf);
        setWorkspaces((prev) =>
          sameWorkspaces(prev, available) ? prev : available,
        );
        setCurrent(s);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const prevPathRef = useRef(location.pathname);
  useEffect(() => {
    const prevPath = prevPathRef.current;
    prevPathRef.current = location.pathname;
    if (!current) return;
    // Refresh workspace list only when leaving /setup or privacy/settings where workspaces may be created, renamed, or deleted.
    if (
      prevPath === location.pathname ||
      (!prevPath.startsWith("/setup") &&
        !prevPath.endsWith("/settings") &&
        !prevPath.endsWith("/privacy") &&
        workspaces.length > 0)
    )
      return;
    void api<{ id: string; name: string }[]>("/api/admin/workspaces")
      .then((available) =>
        setWorkspaces((prev) =>
          sameWorkspaces(prev, available) ? prev : available,
        ),
      )
      .catch(() => {});
  }, [current, location.pathname, workspaces.length]);
  const onSetupRoute = location.pathname === "/setup";
  useEffect(() => {
    void onSetupRoute;
    if (!current?.admin.operator) {
      setSetupActive(undefined);
      return;
    }
    let live = true;
    void api<Pick<Progress, "active">>("/api/setup/progress")
      .then((progress) => {
        if (live) setSetupActive(progress.active);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [current, onSetupRoute]);
  const hasValidPathWorkspace =
    !!pathWorkspace && workspaces.some((w) => w.id === pathWorkspace);
  const hasValidQueryWorkspace =
    !!requestedWorkspace && workspaces.some((w) => w.id === requestedWorkspace);
  const chosen =
    (hasValidPathWorkspace
      ? pathWorkspace
      : hasValidQueryWorkspace
        ? requestedWorkspace
        : workspace && workspaces.some((w) => w.id === workspace)
          ? workspace
          : workspaces[0]?.id) || "";
  const canonicalUrl = (() => {
    if (!current || loading || !parsedPath) return null;
    const legacyAlias: Record<string, string> = {
      "": "overview",
      chats: "members",
      "access-policy": "members",
      runs: "threads",
    };
    const resolvedSubpath =
      parsedPath.subpath === "plugins" && locationParams.has("github")
        ? workspaceSettingsPaths.github
        : (legacyAlias[parsedPath.subpath] ?? parsedPath.subpath);
    if (chosen) {
      if (pathWorkspace && !hasValidPathWorkspace) {
        const targetSubpath = isDeploymentSubpath(resolvedSubpath)
          ? resolvedSubpath
          : "overview";
        return workspacePath(chosen, targetSubpath);
      }
      if (
        pathWorkspace !== chosen ||
        parsedPath.subpath !== resolvedSubpath ||
        locationParams.has("workspace")
      ) {
        return workspacePath(chosen, resolvedSubpath, {
          query: locationParams,
          hash: location.hash,
        });
      }
      return null;
    }
    if (pathWorkspace !== null) {
      return isDeploymentSubpath(resolvedSubpath)
        ? adminPath(resolvedSubpath, "", {
            query: locationParams,
            hash: location.hash,
          })
        : "/admin";
    }
    return null;
  })();
  const handleWorkspaceDeleted = useCallback(
    async (deletedId: string) => {
      let available = workspaces.filter((w) => w.id !== deletedId);
      try {
        available = await api<{ id: string; name: string }[]>(
          "/api/admin/workspaces",
        );
      } catch {}
      setWorkspaces(available);
      const next = available[0]?.id ?? "";
      setWorkspace(next);
      navigate(next ? workspacePath(next, "overview") : "/admin", {
        replace: true,
      });
    },
    [navigate, workspaces],
  );
  const selectWorkspace = (id: string) => {
    setWorkspace(id);
    const nextSubpath = workspaceSwitchSubpath(
      parsedPath?.subpath || "overview",
    );
    const params = new URLSearchParams(location.search);
    params.delete("workspace");
    params.delete("offset");
    params.delete("listOffset");
    params.delete("threadOffset");
    params.delete("thread");
    params.delete("github");
    navigate(workspacePath(id, nextSubpath, { query: params }));
  };
  const setupLayout = !!current && location.pathname === "/setup";
  const navigation: [string, string][] = [
    ["overview", "Overview"],
    ["members", "Groups & Members"],
    ["missions", "Missions"],
    ["workflows", "Workflows"],
    ["skills", "Skills"],
    ["instructions", "Instructions"],
    ["threads", "Threads"],
    ["usage", "Usage"],
    ["model-usage", "Model usage"],
    ["audit", "Audit"],
    ["deletion", "Privacy"],
    ["settings", "Settings"],
  ];
  const operatorOnly = !!current?.admin.operator && !current.admin.telegramId;
  const visibleNavigation = operatorOnly
    ? navigation.filter(([path]) =>
        [
          "overview",
          "members",
          "missions",
          "workflows",
          "skills",
          "threads",
          "model-usage",
          "settings",
        ].includes(path),
      )
    : navigation;
  if (loading || error)
    return (
      <main className="app-loading">
        <div
          className="brand"
          role="status"
          aria-label={loading ? "Opening Telo" : "Telo"}
          aria-busy={loading}
        >
          <img
            className="brand-mark"
            src="/assets/telo-mark.svg"
            width="42"
            height="42"
            alt=""
          />
          Telo
        </div>
        {error && (
          <section className="card">
            <Notice error>{error}</Notice>
            <button type="button" onClick={() => void load()}>
              Try again
            </button>
          </section>
        )}
      </main>
    );
  return (
    <div
      className={
        current && !setupLayout
          ? "layout"
          : `layout layout-auth${setupLayout ? " layout-setup" : ""}`
      }
    >
      <ApplicationUpdate session={current} request={api} />
      <Sidebar enabled={!!current && !setupLayout}>
        <div className="brand">
          <img
            className="brand-mark"
            src="/assets/telo-mark.svg"
            width="42"
            height="42"
            alt=""
          />
          Telo
        </div>
        {current && !setupLayout ? (
          <>
            <WorkspacePicker
              workspaces={workspaces}
              chosen={chosen}
              operator={current.admin.operator}
              onSelect={selectWorkspace}
              onCreate={() => navigate("/setup?new=1&step=workspace")}
            />
            <nav>
              {chosen &&
                visibleNavigation
                  .filter(([path]) => path !== "settings")
                  .map(([path, label]) =>
                    path === "threads" &&
                    parsedPath?.subpath.startsWith("runs/") ? (
                      <Link
                        key={path}
                        to={workspacePath(chosen, "threads")}
                        className="active"
                        aria-current="page"
                      >
                        {label}
                      </Link>
                    ) : (
                      <NavLink key={path} to={workspacePath(chosen, path)}>
                        {label}
                      </NavLink>
                    ),
                  )}
              {chosen && current.admin.operator && (
                <NavLink to={workspacePath(chosen, "plugins")}>Plugins</NavLink>
              )}
              {chosen && (
                <NavLink
                  to={workspacePath(chosen, workspaceSettingsPaths.workspace)}
                >
                  Settings
                </NavLink>
              )}
              {current.admin.operator && (
                <>
                  <p className="nav-label">DEPLOYMENT</p>
                  <NavLink to={adminPath("model", chosen)}>
                    Model settings
                  </NavLink>
                  <NavLink to={adminPath("site", chosen)}>Site domain</NavLink>
                  {setupActive === false && (
                    <NavLink to="/setup">Setup</NavLink>
                  )}
                  <NavLink to={adminPath("operations", chosen)}>
                    Operations
                  </NavLink>
                  <NavLink to={adminPath("logs", chosen)}>Runtime logs</NavLink>
                </>
              )}
            </nav>
            <div className="account">
              <Action
                icon="logout"
                iconPosition="end"
                visibleLabel={
                  current.admin.telegramId
                    ? `${current.admin.username} · ${current.admin.telegramId}`
                    : current.admin.username
                }
                className="account-logout"
                onClick={async () => {
                  await api("/api/admin/auth/logout", "POST", {});
                  setCsrf("");
                  setCurrent(undefined);
                  setWorkspace("");
                  setWorkspaces([]);
                  navigate("/admin", { replace: true });
                }}
              >
                Sign out
              </Action>
              <ThemeSwitch />
            </div>
          </>
        ) : (
          <>
            <div className="auth-hero">
              <p className="auth-hero-kicker">A WORKSPACE FOR YOUR TEAM</p>
              <h2>Make room for better work.</h2>
              <p className="auth-hero-copy">
                Set up your assistant, connect Telegram, and choose how your
                team works with it.
              </p>
              <AuthNetwork />
            </div>
            <p className="auth-hero-footer">Telo / Your deployment</p>
            {current && (
              <div className="account setup-account">
                <Action
                  icon="logout"
                  iconPosition="end"
                  visibleLabel={
                    current.admin.telegramId
                      ? `${current.admin.username} · Telegram linked`
                      : current.admin.username
                  }
                  className="account-logout"
                  onClick={async () => {
                    await api("/api/admin/auth/logout", "POST", {});
                    setCsrf("");
                    setCurrent(undefined);
                    setWorkspace("");
                    setWorkspaces([]);
                    navigate("/admin", { replace: true });
                  }}
                >
                  Sign out
                </Action>
                <ThemeSwitch />
              </div>
            )}
          </>
        )}
      </Sidebar>
      <main
        className={
          setupLayout ? "setup-main" : !current ? "auth-main" : undefined
        }
      >
        {!current ? (
          <Auth
            claim={!initialized}
            onDone={async () => {
              const [session, available] = await Promise.all([
                api<Session>("/api/admin/auth/session"),
                api<{ id: string; name: string }[]>("/api/admin/workspaces"),
              ]);
              setCsrf(session.csrf);
              setInitialized(true);
              setWorkspaces(available);
              setCurrent(session);
              if (!initialized) {
                navigate("/setup", { replace: true });
                return;
              }
              const targetWorkspace =
                (pathWorkspace && available.some((w) => w.id === pathWorkspace)
                  ? pathWorkspace
                  : requestedWorkspace &&
                      available.some((w) => w.id === requestedWorkspace)
                    ? requestedWorkspace
                    : available[0]?.id) ?? "";
              if (targetWorkspace) {
                navigate(workspacePath(targetWorkspace, "overview"), {
                  replace: true,
                });
              } else {
                navigate("/admin", { replace: true });
              }
            }}
          />
        ) : canonicalUrl ? (
          <Navigate to={canonicalUrl} replace />
        ) : (
          <Suspense
            fallback={
              <Page title="Loading…">
                <SkeletonRows label="Loading page" rows={4} />
              </Page>
            }
          >
            <Routes>
              <Route path="/setup" element={<Setup />} />
              {["/admin/workspaces/:workspaceId", "/admin"].map((base) => (
                <Route key={base} path={base}>
                  <Route
                    path="model"
                    element={
                      current.admin.operator ? (
                        <ModelSettings />
                      ) : (
                        <Page title="Operator access required">
                          <p>
                            Model settings are available to deployment
                            operators.
                          </p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="operations"
                    element={<Operations key={chosen} workspaceId={chosen} />}
                  />
                  <Route
                    path="site"
                    element={
                      current.admin.operator ? (
                        <Page
                          title="Site domain"
                          description="Set the public address for this admin panel and its connected services."
                        >
                          <SiteDomain
                            key={chosen}
                            request={api}
                            workspaceId={chosen}
                          />
                        </Page>
                      ) : (
                        <Page title="Operator access required">
                          <p>
                            Site domains can be managed by deployment operators.
                          </p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="plugins"
                    element={
                      current.admin.operator ? (
                        chosen ? (
                          <Plugins
                            key={chosen}
                            request={api}
                            workspaceId={chosen}
                          />
                        ) : (
                          <Setup />
                        )
                      ) : (
                        <Page title="Operator access required">
                          <p>Plugins can be managed by deployment operators.</p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="plugins/packages/:repositoryId"
                    element={
                      current.admin.operator ? (
                        chosen ? (
                          <PackageDetail
                            key={chosen}
                            request={api}
                            workspaceId={chosen}
                            actor={current.admin.telegramId}
                          />
                        ) : (
                          <Setup />
                        )
                      ) : (
                        <Page title="Operator access required">
                          <p>Plugins can be managed by deployment operators.</p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="plugins/file/:pluginId"
                    element={
                      current.admin.operator ? (
                        chosen ? (
                          <Plugins
                            key={chosen}
                            request={api}
                            workspaceId={chosen}
                            view="installed"
                          />
                        ) : (
                          <Setup />
                        )
                      ) : (
                        <Page title="Operator access required">
                          <p>Plugins can be managed by deployment operators.</p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="plugins/market/:pluginId"
                    element={
                      current.admin.operator ? (
                        chosen ? (
                          <Plugins
                            key={chosen}
                            request={api}
                            workspaceId={chosen}
                            view="market"
                          />
                        ) : (
                          <Setup />
                        )
                      ) : (
                        <Page title="Operator access required">
                          <p>Plugins can be managed by deployment operators.</p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="plugins/:pluginId"
                    element={
                      current.admin.operator ? (
                        chosen ? (
                          <Plugins
                            key={chosen}
                            request={api}
                            workspaceId={chosen}
                            view="installed"
                          />
                        ) : (
                          <Setup />
                        )
                      ) : (
                        <Page title="Operator access required">
                          <p>Plugins can be managed by deployment operators.</p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="logs"
                    element={
                      current.admin.operator ? (
                        <RuntimeLogs request={api} />
                      ) : (
                        <Page title="Operator access required">
                          <p>
                            Runtime logs are available to deployment operators.
                          </p>
                        </Page>
                      )
                    }
                  />
                  <Route
                    path="chats"
                    element={
                      <Navigate
                        to={adminPath("members", chosen, {
                          query: locationParams,
                        })}
                        replace
                      />
                    }
                  />
                  <Route
                    path="access-policy"
                    element={
                      <Navigate
                        to={adminPath("members", chosen, {
                          query: locationParams,
                        })}
                        replace
                      />
                    }
                  />
                  <Route
                    path="workflows/:workflowId"
                    element={
                      chosen ? <WorkflowDetailRoute id={chosen} /> : <Setup />
                    }
                  />
                  <Route
                    path="runs"
                    element={
                      <Navigate
                        to={adminPath("threads", chosen, {
                          query: locationParams,
                        })}
                        replace
                      />
                    }
                  />
                  <Route
                    path="threads/:threadId"
                    element={
                      chosen ? <ThreadDetailRoute id={chosen} /> : <Setup />
                    }
                  />
                  <Route
                    path="runs/:runId"
                    element={
                      chosen ? <RunDetailRoute id={chosen} /> : <Setup />
                    }
                  />
                  {(["workspace", "bot", "github"] as const).map((category) => (
                    <Route
                      key={category}
                      path={workspaceSettingsPaths[category]}
                      element={
                        chosen ? (
                          <SettingsLayout
                            id={chosen}
                            category={category}
                            operator={current.admin.operator}
                          >
                            <Suspense
                              key={`${chosen}:${category}`}
                              fallback={
                                <section className="card">
                                  <SkeletonRows
                                    label="Loading settings"
                                    rows={3}
                                  />
                                </section>
                              }
                            >
                              {category === "workspace" ? (
                                <WorkspacePage
                                  id={chosen}
                                  resource="settings"
                                  admin={current.admin}
                                  onWorkspaceDeleted={handleWorkspaceDeleted}
                                />
                              ) : category === "bot" ? (
                                <BotSettings id={chosen} />
                              ) : (
                                <GitHubSettings
                                  request={api}
                                  workspaceId={chosen}
                                />
                              )}
                            </Suspense>
                          </SettingsLayout>
                        ) : (
                          <Setup />
                        )
                      }
                    />
                  ))}
                  {visibleNavigation
                    .filter(([path]) => path !== "settings")
                    .map(([path]) => (
                      <Route
                        key={path}
                        path={path}
                        element={
                          chosen ? (
                            path === "overview" ? (
                              <WorkspaceOverview
                                key={chosen}
                                id={chosen}
                                admin={current.admin}
                              />
                            ) : (
                              <WorkspacePage
                                key={`${chosen}:${path}`}
                                id={chosen}
                                resource={path}
                                admin={current.admin}
                                onWorkspaceDeleted={handleWorkspaceDeleted}
                              />
                            )
                          ) : (
                            <Setup />
                          )
                        }
                      />
                    ))}
                </Route>
              ))}
              <Route
                path="*"
                element={
                  chosen ? (
                    <WorkspaceOverview
                      key={chosen}
                      id={chosen}
                      admin={current.admin}
                    />
                  ) : current.admin.operator ? (
                    <Setup />
                  ) : (
                    <Page title="Link your Telegram identity">
                      <p>
                        Ask your deployment operator to enroll your Telegram ID
                        and issue an identity verification link for this
                        account.
                      </p>
                    </Page>
                  )
                }
              />
            </Routes>
          </Suspense>
        )}
      </main>
      {current && chosen && !setupLayout && (
        <Suspense fallback={null}>
          <SelfCheck
            key={`${current.admin.id}:${chosen}`}
            workspaceId={chosen}
            workspaceName={
              workspaces.find((w) => w.id === chosen)?.name ?? "Workspace"
            }
            request={api}
          />
        </Suspense>
      )}
    </div>
  );
}
function AppRoot() {
  const { pathname } = useLocation();
  if (pathname === "/admin/github-popup")
    return (
      <Suspense fallback={null}>
        <GitHubPopupCallback />
      </Suspense>
    );
  return <Shell />;
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <BrowserRouter>
      <ToastProvider>
        <AppRoot />
      </ToastProvider>
    </BrowserRouter>,
  );
