import type { Sql } from "../db/pool.ts";
import { type DevelopmentTask, developmentStopped } from "./development.ts";

type DevelopmentPoll = Pick<
  DevelopmentTask,
  | "state"
  | "contentRemoved"
  | "memoryInvalidated"
  | "cleanupAttemptId"
  | "conversationAttemptId"
  | "cancelRequested"
  | "leaseUntil"
  | "nextPollAt"
>;
type ReleasePoll = Pick<
  DevelopmentTask,
  | "state"
  | "revision"
  | "contentRemoved"
  | "memoryInvalidated"
  | "cleanupAttemptId"
  | "attemptId"
  | "cancelRequested"
  | "leaseUntil"
> & {
  objective?: Pick<NonNullable<DevelopmentTask["objective"]>, "kind"> | null;
  release?: Pick<
    NonNullable<DevelopmentTask["release"]>,
    "state" | "publishAuthorized" | "revision" | "nextPollAt"
  > | null;
};
type PollTask = DevelopmentPoll &
  ReleasePoll & { id: string; hasMemory: boolean };

export interface CodingWork {
  id: string;
  development: boolean;
  release: boolean;
  conversation: boolean;
  hasMemory: boolean;
}

export const pendingExchangeCondition =
  "(data->>'state' NOT IN ('answered','unknown','cancelled') OR data->>'cleanup'='true')";

export function pollDelayed(until: string | null | undefined, now: number) {
  return Date.parse(until ?? "") > now;
}

/** Both discovery and the locked claim use the same due-time and state gates. */
export function developmentWorkDue(t: DevelopmentPoll, now: number) {
  if (pollDelayed(t.leaseUntil, now) || pollDelayed(t.nextPollAt, now))
    return false;
  if (t.contentRemoved || t.memoryInvalidated) return true;
  if (t.conversationAttemptId && !t.cancelRequested) return false;
  if (t.cleanupAttemptId) return true;
  if (developmentStopped(t.state)) return false;
  return !["review", "waiting"].includes(t.state) || !!t.cancelRequested;
}

export function releaseWorkDue(t: ReleasePoll, now: number) {
  return Boolean(
    t.objective?.kind === "release" &&
      t.state === "review" &&
      t.release?.publishAuthorized &&
      t.revision === t.release.revision &&
      !t.cleanupAttemptId &&
      !t.attemptId &&
      !["published", "blocked"].includes(t.release.state) &&
      !t.cancelRequested &&
      !t.contentRemoved &&
      !t.memoryInvalidated &&
      !pollDelayed(t.release.nextPollAt, now) &&
      !pollDelayed(t.leaseUntil, now),
  );
}

/** Only scheduling metadata crosses the wire, even when old tasks contain release assets. */
export async function codingWork(
  sql: Sql,
  workspaceId: string,
  taskId?: string,
  now = Date.now(),
): Promise<CodingWork[]> {
  const params = [workspaceId, taskId ?? null];
  const [tasks, exchanges] = await Promise.all([
    sql.query<{ poll: PollTask }>(
      `SELECT jsonb_build_object(
         'id', id, 'state', data->'state', 'revision', data->'revision',
         'contentRemoved', data->'contentRemoved', 'memoryInvalidated', data->'memoryInvalidated',
         'cleanupAttemptId', data->'cleanupAttemptId', 'conversationAttemptId', data->'conversationAttemptId',
         'attemptId', data->'attemptId', 'cancelRequested', data->'cancelRequested',
         'leaseUntil', data->'leaseUntil', 'nextPollAt', data->'nextPollAt',
         'hasMemory', data ?| ARRAY['memory','referenceMemory'],
         'objective', jsonb_build_object('kind', data->'objective'->'kind'),
         'release', jsonb_build_object('state', data->'release'->'state',
           'publishAuthorized', data->'release'->'publishAuthorized',
           'revision', data->'release'->'revision', 'nextPollAt', data->'release'->'nextPollAt')
       ) AS poll FROM coding_tasks
       WHERE workspace_id=$1 AND ($2::uuid IS NULL OR id=$2)
       ORDER BY updated_at DESC,id`,
      params,
    ),
    sql.query<{ task_id: string; lease_until: string | null }>(
      `SELECT task_id,data->>'leaseUntil' AS lease_until FROM coding_task_events
       WHERE workspace_id=$1 AND ($2::uuid IS NULL OR task_id=$2)
         AND id LIKE 'conversation:message:%' AND ${pendingExchangeCondition}`,
      params,
    ),
  ]);
  const conversations = new Set(
    exchanges.rows
      .filter((e) => !pollDelayed(e.lease_until, now))
      .map((e) => e.task_id),
  );
  return tasks.rows.flatMap(({ poll: t }) => {
    const development = developmentWorkDue(t, now);
    const release = releaseWorkDue(t, now);
    // The exchange ledger is authoritative, even without a task-level hint.
    const conversation =
      !t.contentRemoved && !t.memoryInvalidated && conversations.has(t.id);
    return development || release || conversation
      ? [
          {
            id: t.id,
            development,
            release,
            conversation,
            hasMemory: t.hasMemory,
          },
        ]
      : [];
  });
}
