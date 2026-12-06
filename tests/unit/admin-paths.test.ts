import { describe, expect, test } from "bun:test";
import {
  adminPath,
  isDeploymentSubpath,
  parseAdminPath,
  workspacePath,
  workspaceSwitchSubpath,
} from "../../src/admin/paths.ts";

describe("admin workspace path helpers", () => {
  test("parseAdminPath extracts workspaceId and subpath", () => {
    expect(parseAdminPath("/admin/workspaces/ws-1/overview")).toEqual({
      workspaceId: "ws-1",
      subpath: "overview",
    });
    expect(parseAdminPath("/admin/workspaces/ws%201/plugins/codex")).toEqual({
      workspaceId: "ws 1",
      subpath: "plugins/codex",
    });
    expect(parseAdminPath("/admin/workspaces/ws-1")).toEqual({
      workspaceId: "ws-1",
      subpath: "",
    });
    expect(parseAdminPath("/admin/workspaces/ws-1/")).toEqual({
      workspaceId: "ws-1",
      subpath: "",
    });
    expect(parseAdminPath("/admin/overview")).toEqual({
      workspaceId: null,
      subpath: "overview",
    });
    expect(parseAdminPath("/admin")).toEqual({
      workspaceId: null,
      subpath: "",
    });
    expect(parseAdminPath("/setup")).toBeNull();
  });

  test("workspacePath builds canonical URLs and strips workspace query param", () => {
    expect(workspacePath("ws-1")).toBe("/admin/workspaces/ws-1/overview");
    expect(workspacePath("ws-1", "/admin/plugins/codex")).toBe(
      "/admin/workspaces/ws-1/plugins/codex",
    );
    expect(
      workspacePath("ws-1", "/admin/workspaces/old/threads", {
        query: new URLSearchParams("workspace=old&offset=25"),
        hash: "top",
      }),
    ).toBe("/admin/workspaces/ws-1/threads?offset=25#top");
  });

  test("adminPath falls back to /admin/:subpath without workspaceId", () => {
    expect(adminPath("operations", "ws-1")).toBe(
      "/admin/workspaces/ws-1/operations",
    );
    expect(adminPath("operations", "")).toBe("/admin/operations");
    expect(adminPath("", "")).toBe("/admin");
  });

  test("workspaceSwitchSubpath maps item detail pages back to their collection", () => {
    expect(workspaceSwitchSubpath("settings")).toBe("settings");
    expect(workspaceSwitchSubpath("plugins/codex")).toBe("plugins/codex");
    expect(workspaceSwitchSubpath("threads/t-1")).toBe("threads");
    expect(workspaceSwitchSubpath("runs/r-1")).toBe("threads");
    expect(workspaceSwitchSubpath("workflows/wf-1")).toBe("workflows");
    expect(workspaceSwitchSubpath("plugins/packages/repo-1")).toBe("plugins");
    expect(workspaceSwitchSubpath("")).toBe("overview");
  });

  test("isDeploymentSubpath identifies deployment routes", () => {
    expect(isDeploymentSubpath("model")).toBe(true);
    expect(isDeploymentSubpath("site")).toBe(true);
    expect(isDeploymentSubpath("operations")).toBe(true);
    expect(isDeploymentSubpath("logs")).toBe(true);
    expect(isDeploymentSubpath("overview")).toBe(false);
    expect(isDeploymentSubpath("settings")).toBe(false);
  });
});
