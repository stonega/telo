import { randomUUID } from "node:crypto";
import type { PgBoss } from "pg-boss";
import type { Store } from "../db/repositories.ts";
import { type Run, requireThat, type Workspace } from "../domain.ts";
import { notifyRunFailure } from "../telegram/feedback.ts";
import { audit, authorize } from "../workspaces/policy.ts";
import { visibleRuns } from "../workspaces/service.ts";

function needsRecovery(status: Run["status"], leaseUntil?: string | null) {
  return (
    status === "queued" ||
    (status === "running" && !(Date.parse(leaseUntil ?? "") > Date.now()))
  );
}

export async function recoverJobs(store: Store, boss: PgBoss) {
  const deployment = await store.deployment();
  if (deployment.paused) return;
  const rows = await store.pool.query<{
    id: string;
    workspace_id: string;
    target_id: string;
    status: Run["status"];
    lease_until: string | null;
  }>(
    `SELECT o.id,o.workspace_id,o.target_id,r.status,r.data->>'leaseUntil' AS lease_until
     FROM workspace_runs r
     JOIN outbox o ON o.workspace_id=r.workspace_id AND o.target_id=r.id
     WHERE r.status IN ('queued','running') AND o.kind='run' AND o.dispatched_at IS NOT NULL`,
  );
  for (const row of rows.rows) {
    if (!needsRecovery(row.status, row.lease_until)) continue;
    const scope = { workspaceId: row.workspace_id };
    if (!(await store.deployment(undefined, scope)).active) continue;
    const job = await boss.getJobById("run", row.id);
    if (job && ["created", "retry", "active"].includes(job.state)) continue;
    await store.change(scope.workspaceId, async (current, sql) => {
      const run = current.runs.find((r) => r.id === row.target_id);
      if (
        current.deletion ||
        !run ||
        !needsRecovery(run.status, run.leaseUntil)
      )
        return;
      const fresh = await store.deployment(sql, scope);
      if (!fresh.active || fresh.paused) return;
      if (job?.state === "failed" && run.status === "queued") {
        run.status = "failed";
        run.error = "queue_retries_exhausted";
        run.finishedAt = new Date().toISOString();
        notifyRunFailure(current, run);
        audit(current, "worker", "run.queue_failed", run.id);
      } else
        await sql.query(
          "UPDATE outbox SET dispatched_at=NULL,id=$2 WHERE id=$1 AND workspace_id=$3 AND dispatched_at IS NOT NULL",
          [row.id, randomUUID(), scope.workspaceId],
        );
    });
  }
}
export function reconcileCharge(
  w: Workspace,
  actor: string,
  runId: string,
  attemptId: string,
  actualUsd: number,
  reference: string,
) {
  authorize(w, actor, true);
  const run = visibleRuns(w, actor).find((r) => r.id === runId);
  requireThat(run, "not_found", 404);
  const attempt = run.attempts.find((a) => a.id === attemptId);
  requireThat(
    attempt &&
      (attempt.status === "unknown" ||
        (attempt.status === "settled" &&
          attempt.pricingUnknown &&
          attempt.actual === undefined)),
    "charge_not_reconcilable",
    409,
  );
  requireThat(
    Number.isFinite(actualUsd) &&
      actualUsd >= 0 &&
      actualUsd <= 100 &&
      reference.trim().length >= 3,
    "invalid_reconciliation",
  );
  attempt.actual = actualUsd;
  attempt.reconciliation = { actor, reference, at: new Date().toISOString() };
  attempt.status = "settled";
  audit(w, actor, "usage.reconciled", `${runId}:${attemptId}`);
}
export function resolveDelivery(
  w: Workspace,
  actor: string,
  id: string,
  action: "confirm_sent" | "abandon",
  remoteId?: number,
) {
  authorize(w, actor, true);
  const d = w.deliveries.find((d) => d.id === id);
  requireThat(
    d &&
      (d.actor === actor || w.chats.some((c) => c.id === d.chatId && c.active)),
    "not_found",
    404,
  );
  requireThat(d.state === "delivery_unknown", "delivery_not_ambiguous", 409);
  if (action === "confirm_sent") {
    requireThat(
      remoteId && Number.isSafeInteger(remoteId) && remoteId > 0,
      "remote_message_id_required",
    );
    d.state = "sent";
    d.remoteId = remoteId;
  } else d.state = "failed";
  audit(w, actor, `delivery.${action}`, id);
}
