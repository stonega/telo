import type { Store, WorkspaceCore } from "../db/repositories.ts";
import type { Deployment } from "../domain.ts";

/** A hint only: maintenance still applies policy and mutations under the workspace lock. */
export async function needsWorkspaceMaintenance(
  store: Store,
  workspace: WorkspaceCore,
  deployment: Deployment,
  now = new Date(),
) {
  if (workspace.deletion) return !workspace.deletion.purgedAt;
  const at = now.getTime();
  if (
    workspace.approvals.some(
      (a) => !a.decision && Date.parse(a.expiresAt) <= at,
    )
  )
    return true;
  const canSchedule =
    deployment.active && !deployment.paused && !workspace.settings.paused;
  if (
    canSchedule &&
    workspace.workflows.some(
      (f) =>
        f.status === "active" &&
        (!f.spec.trigger || f.spec.trigger.kind === "schedule") &&
        f.nextAt &&
        !(Date.parse(f.nextAt) > at),
    )
  )
    return true;
  const { rows } = await store.pool.query<{ due: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM workspace_runs
       WHERE workspace_id=$1 AND status IN ('queued','running','awaiting_approval')
     ) OR ($2::boolean AND EXISTS (
       SELECT 1 FROM workspace_mission_waits
       WHERE workspace_id=$1 AND status='pending'
         AND (kind IN ('approval','coding_task') OR (kind='timer' AND due_at<=$3))
     )) AS due`,
    [workspace.id, canSchedule, now.toISOString()],
  );
  return rows[0]?.due === true;
}

/** Discover retry/stale-send candidates without loading completed deliveries or runs. */
export async function dueDeliveryIds(
  store: Store,
  workspaceId: string,
  now = Date.now(),
) {
  const { rows } = await store.pool.query<{
    id: string;
    state: "pending" | "sending";
    next_at: string | null;
    started_at: string | null;
  }>(
    `SELECT id,state,data->>'nextAt' AS next_at,data->>'startedAt' AS started_at
     FROM workspace_deliveries WHERE workspace_id=$1 AND state IN ('pending','sending')
     ORDER BY seq`,
    [workspaceId],
  );
  return rows
    .filter((d) =>
      d.state === "pending"
        ? !d.next_at || Date.parse(d.next_at) <= now
        : Date.parse(d.started_at ?? "") + 30000 < now,
    )
    .map((d) => d.id);
}
