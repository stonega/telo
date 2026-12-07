const ADMIN_PREFIX = "/admin";
const WORKSPACES_PREFIX = "/admin/workspaces/";

const DEPLOYMENT_SUBPATHS = new Set(["model", "site", "operations", "logs"]);

export const workspaceSettingsPaths = {
  workspace: "settings",
  bot: "settings/bot",
  github: "settings/github",
} as const;

export function isDeploymentSubpath(subpath: string): boolean {
  const clean = subpath.replace(/^\/+|\/+$/g, "");
  return DEPLOYMENT_SUBPATHS.has(clean);
}

/**
 * Parse an `/admin/...` pathname into an optional workspace ID and subpath.
 * Returns `null` when the pathname is not under `/admin`.
 */
export function parseAdminPath(pathname: string): {
  workspaceId: string | null;
  subpath: string;
} | null {
  if (pathname === ADMIN_PREFIX || pathname === `${ADMIN_PREFIX}/`) {
    return { workspaceId: null, subpath: "" };
  }
  if (!pathname.startsWith(`${ADMIN_PREFIX}/`)) {
    return null;
  }
  if (pathname.startsWith(WORKSPACES_PREFIX)) {
    const rest = pathname.slice(WORKSPACES_PREFIX.length);
    const slash = rest.indexOf("/");
    const rawId = slash === -1 ? rest : rest.slice(0, slash);
    if (!rawId) {
      return { workspaceId: null, subpath: "" };
    }
    let workspaceId: string;
    try {
      workspaceId = decodeURIComponent(rawId);
    } catch {
      workspaceId = rawId;
    }
    const subpath =
      slash === -1 ? "" : rest.slice(slash + 1).replace(/^\/+|\/+$/g, "");
    return { workspaceId, subpath };
  }
  return {
    workspaceId: null,
    subpath: pathname.slice(ADMIN_PREFIX.length + 1).replace(/^\/+|\/+$/g, ""),
  };
}

function normalizeSubpath(path: string): string {
  const parsed = parseAdminPath(path);
  if (parsed) return parsed.subpath;
  return path.replace(/^\/+|\/+$/g, "");
}

function formatQueryAndHash(
  query?: Record<string, string | undefined> | URLSearchParams,
  hash?: string,
  stripWorkspace = false,
): string {
  const params =
    query instanceof URLSearchParams
      ? new URLSearchParams(query)
      : new URLSearchParams();
  if (query && !(query instanceof URLSearchParams)) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, value);
    }
  }
  if (stripWorkspace) params.delete("workspace");
  const search = params.toString();
  const normalizedHash = hash ? (hash.startsWith("#") ? hash : `#${hash}`) : "";
  return `${search ? `?${search}` : ""}${normalizedHash}`;
}

/**
 * Build a canonical workspace-scoped admin URL: `/admin/workspaces/:workspaceId/:subpath`.
 */
export function workspacePath(
  workspaceId: string,
  path = "overview",
  options?: {
    query?: Record<string, string | undefined> | URLSearchParams;
    hash?: string;
  },
): string {
  const subpath = normalizeSubpath(path) || "overview";
  const base = `${WORKSPACES_PREFIX}${encodeURIComponent(workspaceId)}/${subpath}`;
  return `${base}${formatQueryAndHash(options?.query, options?.hash, true)}`;
}

/**
 * Build an admin URL, placing `workspaceId` in the path when provided, or falling back
 * to `/admin/:subpath` (used for deployment pages when no workspaces exist yet).
 */
export function adminPath(
  path: string,
  workspaceId?: string,
  options?: {
    query?: Record<string, string | undefined> | URLSearchParams;
    hash?: string;
  },
): string {
  if (workspaceId) {
    return workspacePath(workspaceId, path, options);
  }
  const subpath = normalizeSubpath(path);
  const base = subpath ? `${ADMIN_PREFIX}/${subpath}` : ADMIN_PREFIX;
  return `${base}${formatQueryAndHash(options?.query, options?.hash, false)}`;
}

/**
 * Map a subpath when switching workspaces so item-specific detail routes
 * (threads, runs, workflows, plugin packages) return to their collection view
 * in the newly selected workspace.
 */
export function workspaceSwitchSubpath(subpath: string): string {
  const clean = normalizeSubpath(subpath);
  if (!clean) return "overview";
  if (clean.startsWith("threads/") || clean.startsWith("runs/")) {
    return "threads";
  }
  if (clean.startsWith("workflows/")) {
    return "workflows";
  }
  if (clean.startsWith("plugins/packages/")) {
    return "plugins";
  }
  return clean;
}
