import { describe, expect, test } from "bun:test";
import { Fault, settingsSchema } from "../../src/domain.ts";
import { deleteWorkspace } from "../../src/privacy/service.ts";
import { enrollOwner, newWorkspace } from "../../src/workspaces/service.ts";

function makeWorkspace(name = "Acme Team") {
  const workspace = newWorkspace(
    "operator-1",
    settingsSchema.parse({ name, timezone: "UTC" }),
  );
  enrollOwner(workspace, "101");
  workspace.members.push({ id: "202", role: "member", active: true });
  return workspace;
}

describe("deleteWorkspace", () => {
  test("deletes workspace when operator confirms exact name", () => {
    const workspace = makeWorkspace("Acme Team");
    workspace.approvals.push({
      id: "approval-1",
      actor: "101",
      kind: "instruction",
      target: workspace.id,
      version: 1,
      payload: {},
      hash: "h",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const now = new Date("2026-12-05T00:00:00.000Z");

    const deletion = deleteWorkspace(workspace, "operator-1", "Acme Team", now);

    expect(deletion.requestedAt).toBe(now.toISOString());
    expect(workspace.deletion).toEqual(deletion);
    expect(workspace.approvals[0]?.decision).toBe("revoked");
    expect(
      workspace.audit.some(
        (entry) =>
          entry.action === "workspace.deleted" &&
          entry.actor === "operator-1" &&
          entry.target === workspace.id,
      ),
    ).toBe(true);
  });

  test("allows workspace owner/admin to delete with exact name", () => {
    const workspace = makeWorkspace("Owner Team");
    const deletion = deleteWorkspace(workspace, "101", "Owner Team");
    expect(workspace.deletion).toEqual(deletion);
  });

  test("rejects mismatched workspace name without mutating state", () => {
    const workspace = makeWorkspace("Acme Team");
    for (const wrong of ["acme team", "Acme Team ", "Acme", ""]) {
      expect(() =>
        deleteWorkspace(workspace, "operator-1", wrong),
      ).toThrowError(Fault);
      try {
        deleteWorkspace(workspace, "operator-1", wrong);
      } catch (error) {
        expect(error).toBeInstanceOf(Fault);
        expect((error as Fault).message).toBe("workspace_name_mismatch");
        expect((error as Fault).status).toBe(400);
      }
    }
    expect(workspace.deletion).toBeUndefined();
  });

  test("rejects non-admin members and unauthorized actors", () => {
    const workspace = makeWorkspace("Acme Team");
    for (const actor of ["202", "operator-2", "999"]) {
      try {
        deleteWorkspace(workspace, actor, "Acme Team");
        throw new Error("expected access_denied");
      } catch (error) {
        expect(error).toBeInstanceOf(Fault);
        expect((error as Fault).message).toBe("access_denied");
        expect((error as Fault).status).toBe(403);
      }
    }
    expect(workspace.deletion).toBeUndefined();
  });

  test("rejects deleting an already deleted workspace", () => {
    const workspace = makeWorkspace("Acme Team");
    deleteWorkspace(workspace, "operator-1", "Acme Team");
    try {
      deleteWorkspace(workspace, "operator-1", "Acme Team");
      throw new Error("expected error");
    } catch (error) {
      expect(error).toBeInstanceOf(Fault);
      expect((error as Fault).status).toBe(403);
    }
  });
});
