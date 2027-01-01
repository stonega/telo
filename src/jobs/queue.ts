import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { Client } from "pg";
import { PgBoss } from "pg-boss";
import type { AgentRunner, RunnerProvider } from "../agent/runtime.ts";
import type { BrowserService } from "../browser/service.ts";
import type { CloudflareService } from "../cloudflare/service.ts";
import { purgeRepoQueues } from "../coding/queue.ts";
import type { CodingService } from "../coding/service.ts";
import { pruneDevelopment } from "../coding/tasks.ts";
import { transaction } from "../db/pool.ts";
import type { Store } from "../db/repositories.ts";
import { Fault } from "../domain.ts";
import type { GitHubIssues } from "../github/issues.ts";
import {
  GitHubNotifications,
  hasActiveGitHubNotifications,
} from "../github/notifications.ts";
import type { GitHubPullRequests } from "../github/pull-requests.ts";
import type { GitHubRepositories } from "../github/repositories.ts";
import type { RepositorySync } from "../github/repository-sync.ts";
import type { GitHubUsers } from "../github/users.ts";
import type { GitHubWebhooks } from "../github/webhooks.ts";
import type { GoogleService } from "../google/service.ts";
import { MemoryService } from "../memory/service.ts";
import { pruneRuntimeLogs, RuntimeLogger } from "../observability/logs.ts";
import { purgeWorkspaceMissions } from "../orchestration/store.ts";
import { tickMissions } from "../orchestration/wakeup.ts";
import { sweep } from "../privacy/service.ts";
import type { ReviewExecutor } from "../review-bot/executor.ts";
import type { SearchConsoleService } from "../search-console/service.ts";
import type { SetupService } from "../setup/service.ts";
import { SkillExtractionService } from "../skills/extraction-service.ts";
import { TelegramCommandMenu } from "../telegram/commands.ts";
import { TelegramPoller } from "../telegram/polling.ts";
import { Ingress } from "../telegram/webhook.ts";
import type { TranscriptionProviders } from "../transcription/service.ts";
import { purgeAutomationEvents } from "../workflows/events.ts";
import { tick } from "../workflows/service.ts";
import { deliverAccessHelp } from "./control.ts";
import { DeliveryWorker } from "./delivery.ts";
import { Executor } from "./execute.ts";
import { dueDeliveryIds, needsWorkspaceMaintenance } from "./maintenance.ts";
import { recoverJobs } from "./recovery.ts";
import { RunWorker } from "./runs.ts";

export interface JobData {
  workspaceId: string;
  targetId: string;
}
export function queue(
  url: string,
  log = new RuntimeLogger(undefined, "worker"),
) {
  const boss = new PgBoss({ connectionString: url, migrate: false });
  boss.on("error", (error) => {
    log.write("queue_error", { error });
  });
  return boss;
}
export async function dispatch(store: Store, boss: PgBoss) {
  return transaction(store.pool, async (sql) => {
    const rows = await sql.query(
      "SELECT id,kind,workspace_id,target_id FROM outbox WHERE dispatched_at IS NULL ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED",
    );
    const dispatchedIds: string[] = [];
    for (const row of rows.rows) {
      // pg-boss uses this exact connection; enqueue and outbox acknowledgement commit together.
      await boss.send(
        row.kind,
        { workspaceId: row.workspace_id, targetId: row.target_id },
        {
          id: row.id,
          db: { executeSql: (text, values) => sql.query(text, values) },
        },
      );
      dispatchedIds.push(row.id);
    }
    if (dispatchedIds.length > 0) {
      await sql.query(
        "UPDATE outbox SET dispatched_at=now() WHERE id = ANY($1::uuid[])",
        [dispatchedIds],
      );
    }
    return rows.rowCount;
  });
}

export interface OutboxWakePayload {
  w?: string;
  r?: number;
  d?: string[];
}

function listenOutbox(
  url: string,
  onWake: (payload?: OutboxWakePayload) => void,
  signal: AbortSignal,
  log: RuntimeLogger,
): Promise<void> {
  return (async () => {
    while (!signal.aborted) {
      const client = new Client({
        connectionString: url,
        connectionTimeoutMillis: 5000,
      });
      const disconnected = Promise.withResolvers<void>();
      const onDisconnect = () => disconnected.resolve();
      const onAbort = () => disconnected.resolve();
      client.on("error", onDisconnect);
      client.on("end", onDisconnect);
      client.on("notification", (msg) => {
        if (msg.channel !== "telo_outbox" || signal.aborted) return;
        let parsed: OutboxWakePayload | undefined;
        if (msg.payload) {
          try {
            parsed = JSON.parse(msg.payload) as OutboxWakePayload;
          } catch {
            parsed = undefined;
          }
        }
        onWake(parsed);
      });
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        await client.connect();
        if (!signal.aborted) {
          await client.query("LISTEN telo_outbox");
          // Catch any rows committed before LISTEN became active.
          onWake();
          await disconnected.promise;
        }
      } catch (error) {
        if (!signal.aborted) {
          log.write("worker_maintenance_failed", { error });
        }
      } finally {
        signal.removeEventListener("abort", onAbort);
        client.removeListener("error", onDisconnect);
        client.removeListener("end", onDisconnect);
        await client.end().catch(() => {});
      }
      if (!signal.aborted) {
        await sleep(2000, undefined, { signal }).catch(() => {});
      }
    }
  })();
}

export interface WorkerDependencies {
  store: Store;
  setup: SetupService;
  databaseUrl: string;
  runner?: AgentRunner | RunnerProvider;
  githubIssues?: GitHubIssues;
  coding?: CodingService;
  githubUsers?: GitHubUsers;
  repositorySync?: RepositorySync;
  review?: ReviewExecutor;
  githubPullRequests?: GitHubPullRequests;
  githubRepositories?: GitHubRepositories;
  cloudflare?: CloudflareService;
  google?: GoogleService;
  searchConsole?: SearchConsoleService;
  transcription?: TranscriptionProviders;
  browser?: BrowserService;
  githubWebhooks?: GitHubWebhooks;
}

export async function startWorker(
  deps: WorkerDependencies,
): Promise<() => Promise<void>>;
/** @deprecated Pass a named {@link WorkerDependencies} object. */
export async function startWorker(
  store: Store,
  setup: SetupService,
  url: string,
  runner?: AgentRunner | RunnerProvider,
  githubIssues?: GitHubIssues,
  coding?: CodingService,
  githubUsers?: GitHubUsers,
  review?: ReviewExecutor,
  githubPullRequests?: GitHubPullRequests,
  cloudflare?: CloudflareService,
  google?: GoogleService,
  searchConsole?: SearchConsoleService,
  transcription?: TranscriptionProviders,
  browser?: BrowserService,
  githubWebhooks?: GitHubWebhooks,
): Promise<() => Promise<void>>;
export async function startWorker(
  storeOrDeps: Store | WorkerDependencies,
  setupArg?: SetupService,
  urlArg?: string,
  runnerArg?: AgentRunner | RunnerProvider,
  githubIssuesArg?: GitHubIssues,
  codingArg?: CodingService,
  githubUsersArg?: GitHubUsers,
  reviewArg?: ReviewExecutor,
  githubPullRequestsArg?: GitHubPullRequests,
  cloudflareArg?: CloudflareService,
  googleArg?: GoogleService,
  searchConsoleArg?: SearchConsoleService,
  transcriptionArg?: TranscriptionProviders,
  browserArg?: BrowserService,
  githubWebhooksArg?: GitHubWebhooks,
) {
  const deps: WorkerDependencies =
    "store" in storeOrDeps
      ? storeOrDeps
      : {
          store: storeOrDeps,
          setup: setupArg as SetupService,
          databaseUrl: urlArg as string,
          runner: runnerArg,
          githubIssues: githubIssuesArg,
          coding: codingArg,
          githubUsers: githubUsersArg,
          review: reviewArg,
          githubPullRequests: githubPullRequestsArg,
          cloudflare: cloudflareArg,
          google: googleArg,
          searchConsole: searchConsoleArg,
          transcription: transcriptionArg,
          browser: browserArg,
          githubWebhooks: githubWebhooksArg,
        };
  const {
    store,
    setup,
    databaseUrl: url,
    runner,
    githubIssues,
    coding,
    githubUsers,
    review,
    githubPullRequests,
    githubRepositories,
    cloudflare,
    google,
    searchConsole,
    browser,
    githubWebhooks,
  } = deps;
  const repositorySync = deps.repositorySync ?? githubUsers?.repositorySync;
  const transcription = deps.transcription ?? setup.transcription;
  const boss = queue(url, store.log);
  await boss.start();
  const executor = new Executor(
    store,
    setup,
    runner,
    transcription,
    new Ingress(
      store,
      setup,
      githubUsers,
      google,
      searchConsole,
      repositorySync,
    ),
  );
  const delivery = new DeliveryWorker(store, setup);
  const notifications = new GitHubNotifications(store);
  const shutdown = new AbortController();
  const id = randomUUID();
  const commandMenu = new TelegramCommandMenu(store, setup);
  const memories = new MemoryService(store, setup);
  const skillExtractor = new SkillExtractionService(store, setup);
  const runs = new RunWorker(store, boss, executor, shutdown.signal);
  const runTick = () =>
    runs.poll().catch((error) => {
      store.log.write("worker_maintenance_failed", { error });
    });
  const immediateDeliveries = new Set<Promise<void>>();
  const pendingImmediateDeliveries = new Map<string, Set<string>>();
  let outboxWakeRunning: Promise<void> | undefined;
  let outboxWakePending = false;
  let outboxRunPending = false;
  const triggerImmediateDelivery = (
    workspaceId: string,
    deliveryId: string,
  ) => {
    if (shutdown.signal.aborted || immediateDeliveries.size >= 4) return;
    const task = delivery
      .send(workspaceId, deliveryId)
      .catch((error) => {
        store.log.write("worker_maintenance_failed", {
          workspaceId,
          error,
        });
      })
      .finally(() => {
        immediateDeliveries.delete(task);
      });
    immediateDeliveries.add(task);
  };
  const wakeOutbox = (payload?: OutboxWakePayload) => {
    if (shutdown.signal.aborted) return;
    if (payload?.r) outboxRunPending = true;
    if (payload?.w && Array.isArray(payload.d) && payload.d.length > 0) {
      let set = pendingImmediateDeliveries.get(payload.w);
      if (!set) {
        set = new Set();
        pendingImmediateDeliveries.set(payload.w, set);
      }
      for (const id of payload.d) {
        if (typeof id === "string" && id) set.add(id);
      }
    }
    outboxWakePending = true;
    if (outboxWakeRunning) return;
    outboxWakeRunning = (async () => {
      while (outboxWakePending && !shutdown.signal.aborted) {
        outboxWakePending = false;
        const wakeRuns = outboxRunPending;
        outboxRunPending = false;
        const deliveriesBatch = [...pendingImmediateDeliveries.entries()].map(
          ([workspaceId, ids]) => [workspaceId, [...ids]] as const,
        );
        pendingImmediateDeliveries.clear();
        try {
          const dispatched = await dispatch(store, boss);
          if ((dispatched ?? 0) > 0 || wakeRuns) {
            await runTick();
          }
          for (const [workspaceId, ids] of deliveriesBatch) {
            for (const deliveryId of ids) {
              triggerImmediateDelivery(workspaceId, deliveryId);
            }
          }
        } catch (error) {
          store.log.write("worker_maintenance_failed", { error });
        }
      }
    })().finally(() => {
      outboxWakeRunning = undefined;
    });
  };
  await boss.work<JobData>(
    "delivery",
    { localConcurrency: 2, pollingIntervalSeconds: 1 },
    async (jobs) => {
      for (const job of jobs)
        await delivery.send(job.data.workspaceId, job.data.targetId);
    },
  );
  let busy = false;
  let heartbeatBusy: Promise<void> | undefined;
  const heartbeatTick = () => {
    if (shutdown.signal.aborted) return Promise.resolve();
    heartbeatBusy ??= store.pool
      .query(
        "INSERT INTO worker_heartbeats(id,at) VALUES($1,now()) ON CONFLICT(id) DO UPDATE SET at=now()",
        [id],
      )
      .then(() => {})
      .catch(() => {
        store.log.write("worker_maintenance_failed", {
          error: new Fault("worker_heartbeat_failed", 503),
        });
      })
      .finally(() => {
        heartbeatBusy = undefined;
      });
    return heartbeatBusy;
  };
  let lastLogCleanup = 0;
  let nextRetentionSweep = 0;
  const maintain = async () => {
    if (busy) return;
    busy = true;
    try {
      if (Date.now() - lastLogCleanup > 60000) {
        lastLogCleanup = Date.now();
        try {
          await pruneRuntimeLogs(store.pool);
        } catch {
          store.log.write("log_storage_unavailable");
        }
      }
      await setup.autoActivate();
      const retentionSweep = Date.now() >= nextRetentionSweep;
      let sawDeleted = false;
      for (const workspaceId of await store.ids()) {
        let [d, current] = await Promise.all([
          store.deployment(undefined, { workspaceId }),
          store.readCore(workspaceId),
        ]);
        if (d.telegramWorkspaceId && d.bot && !d.active) {
          await setup.autoActivate(undefined, workspaceId);
          d = await store.deployment(undefined, { workspaceId });
        }
        if (
          retentionSweep ||
          (await needsWorkspaceMaintenance(store, current, d))
        ) {
          await store.change(workspaceId, async (w, sql) => {
            sweep(w);
            await pruneDevelopment(sql, w);
            if (w.deletion) {
              sawDeleted = true;
              await store.releaseWorkspaceTelegramBot(sql, w.id);
              await sql.query(
                "DELETE FROM github_user_flows WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM github_user_accounts WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM github_app_flows WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM workspace_github_apps WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM workspace_github_webhook_recovery WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM github_flows WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM chat_bindings WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query("DELETE FROM outbox WHERE workspace_id=$1", [
                w.id,
              ]);
              await sql.query("DELETE FROM inbox WHERE workspace_id=$1", [
                w.id,
              ]);
              await sql.query(
                "DELETE FROM github_notification_events WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM plugin_notification_events WHERE workspace_id=$1",
                [w.id],
              );
              await sql.query(
                "DELETE FROM runtime_logs WHERE workspace_id=$1",
                [w.id],
              );
              await purgeWorkspaceMissions(sql, w.id);
              await purgeAutomationEvents(sql, w.id);
              await purgeRepoQueues(sql, w.id);
              return;
            }
            if (d.active && !d.paused) {
              tick(w, d.model);
              await tickMissions(sql, w, d.model, { botId: d.bot?.id });
            }
          });
          current = await store.readCore(workspaceId);
        }
        // Durable rate-limit retries and ambiguous-send detection do not rely on queue retry timing.
        await notifications.tick(workspaceId);
        if (current.deletion || !current.chatModel?.transcriptionProviderId)
          transcription.forget(workspaceId);
        browser?.maintain(workspaceId, shutdown.signal);
        if (
          coding &&
          current.deletion &&
          !current.deletion.deviceAuthPurgedAt
        ) {
          try {
            if (await coding.purgeDeletedWorkspaceAuth(workspaceId))
              await store.change(workspaceId, (w) => {
                if (w.deletion)
                  w.deletion.deviceAuthPurgedAt = new Date().toISOString();
              });
          } catch (error) {
            store.log.write("worker_maintenance_failed", {
              workspaceId,
              error,
            });
          }
        }
        if (githubIssues && d.active && !d.paused)
          for (const approval of current.approvals)
            if (
              approval.kind === "github_issue" &&
              approval.decision === "approved" &&
              (!approval.issue || approval.issue.state === "sending")
            )
              await githubIssues.send(workspaceId, approval.id, setup);
        if (githubPullRequests && d.active && !d.paused)
          for (const approval of current.approvals)
            if (
              approval.kind === "github_pull_request" &&
              approval.decision === "approved" &&
              (!approval.pullRequest ||
                approval.pullRequest.state === "sending")
            )
              await githubPullRequests.send(workspaceId, approval.id);
        if (githubRepositories && d.active && !d.paused)
          for (const approval of current.approvals)
            if (
              approval.kind === "github_repository" &&
              approval.decision === "approved" &&
              (!approval.repository || approval.repository.state === "sending")
            )
              await githubRepositories.send(workspaceId, approval.id);
        if (cloudflare && d.active && !d.paused)
          for (const approval of current.approvals)
            if (
              approval.kind === "cloudflare_action" &&
              approval.decision === "approved" &&
              (!approval.cloudflare || approval.cloudflare.state === "sending")
            )
              await cloudflare.send(workspaceId, approval.id);
        for (const id of await dueDeliveryIds(store, workspaceId))
          await delivery.send(workspaceId, id);
      }
      if (retentionSweep) nextRetentionSweep = Date.now() + 60000;
      if (sawDeleted) await store.releaseDeletedDeploymentBot();
      if (retentionSweep) {
        await store.pool.query(
          "DELETE FROM plugin_notification_events WHERE created_at<now()-interval '30 days'",
        );
        await purgeAutomationEvents(store.pool);
      }
      await deliverAccessHelp(store, setup);
      await recoverJobs(store, boss);
      await dispatch(store, boss);
      await heartbeatTick();
      if (retentionSweep) {
        await store.pool.query(
          "DELETE FROM github_flows WHERE expires_at<=now()",
        );
        await store.pool.query(
          "DELETE FROM github_app_flows WHERE expires_at<=now()",
        );
        await store.pool.query("DELETE FROM sessions WHERE expires_at<now()");
        await store.pool.query(
          "DELETE FROM auth_limits WHERE expires_at<now()",
        );
        await store.pool.query(
          "DELETE FROM inbox WHERE accepted_at<now()-interval '30 days'",
        );
      }
    } catch (error) {
      store.log.write("worker_maintenance_failed", { error });
    } finally {
      busy = false;
    }
  };
  await maintain();
  await runTick();
  // Slow maintenance and upstream delivery do not imply that this process died.
  const heartbeatTimer = setInterval(() => void heartbeatTick(), 5000);
  const runTimer = setInterval(() => void runTick(), 1000);
  const outboxListener = listenOutbox(
    url,
    wakeOutbox,
    shutdown.signal,
    store.log,
  );
  const polling =
    setup.telegramTransport === "polling"
      ? new TelegramPoller(
          store,
          setup,
          githubUsers,
          google,
          searchConsole,
          repositorySync,
        ).run(shutdown.signal)
      : Promise.resolve();
  // Observe unexpected infrastructure failures immediately; normal poll failures retry in the loop.
  void polling.catch((error) =>
    store.log.write("telegram_polling_stopped", { error }),
  );
  // Remote coding runs must not block polling, scheduling or worker heartbeats.
  let codingBusy: Promise<void> | undefined;
  const codingTick = () => {
    if (!coding || codingBusy || shutdown.signal.aborted) return;
    codingBusy = (async () => {
      for (const workspaceId of await store.ids()) {
        if (shutdown.signal.aborted) break;
        await coding.tick(workspaceId);
      }
    })()
      .catch((error) => store.log.write("worker_maintenance_failed", { error }))
      .finally(() => {
        codingBusy = undefined;
      });
  };
  let githubBusy: Promise<void> | undefined;
  const githubTick = () => {
    if (
      (!githubUsers && !repositorySync) ||
      githubBusy ||
      shutdown.signal.aborted
    )
      return;
    githubBusy = (async () => {
      if (repositorySync)
        await repositorySync.syncAllWorkspaces(shutdown.signal);
      if (githubUsers) await githubUsers.syncDue();
    })()
      .catch(() => store.log.write("worker_maintenance_failed"))
      .finally(() => {
        githubBusy = undefined;
      });
  };
  githubTick();
  const githubTimer = setInterval(githubTick, 30000);
  let menuBusy: Promise<void> | undefined;
  const menuTick = () => {
    if (menuBusy || shutdown.signal.aborted) return;
    menuBusy = (async () => {
      for (const workspaceId of [
        undefined,
        ...(await store.telegramWorkspaceIds()),
      ]) {
        if (shutdown.signal.aborted) break;
        try {
          await commandMenu.sync(shutdown.signal, workspaceId);
        } catch (error) {
          if (!shutdown.signal.aborted)
            store.log.write("worker_maintenance_failed", {
              workspaceId,
              error,
            });
        }
      }
    })()
      .catch((error) => {
        if (!shutdown.signal.aborted)
          store.log.write("worker_maintenance_failed", { error });
      })
      .finally(() => {
        menuBusy = undefined;
      });
  };
  menuTick();
  const menuTimer = setInterval(menuTick, 5000);
  codingTick();
  const codingTimer = setInterval(codingTick, 5000);
  let reviewBusy: Promise<void> | undefined;
  const reviewTick = () => {
    if (!review || reviewBusy || shutdown.signal.aborted) return;
    reviewBusy = (async () => {
      for (const workspaceId of await store.ids()) {
        if (shutdown.signal.aborted) break;
        await review.tick(workspaceId);
      }
    })()
      .catch((error) => store.log.write("worker_maintenance_failed", { error }))
      .finally(() => {
        reviewBusy = undefined;
      });
  };
  reviewTick();
  const reviewTimer = setInterval(reviewTick, 5000);
  const timer = setInterval(() => void maintain(), 5000);
  // Memory model calls run independently of ingress, delivery and worker heartbeats.
  let memoryBusy: Promise<void> | undefined;
  const memoryTick = () => {
    if (memoryBusy || shutdown.signal.aborted) return;
    memoryBusy = (async () => {
      for (const workspaceId of await store.ids()) {
        if (shutdown.signal.aborted) break;
        await memories.tick(workspaceId, shutdown.signal);
      }
    })()
      .catch((error) => store.log.write("worker_maintenance_failed", { error }))
      .finally(() => {
        memoryBusy = undefined;
      });
  };
  memoryTick();
  const memoryTimer = setInterval(memoryTick, 60000);
  // Autonomous skill extraction runs independently of ingress, delivery and heartbeats.
  let skillExtractBusy: Promise<void> | undefined;
  const skillExtractTick = () => {
    if (skillExtractBusy || shutdown.signal.aborted) return;
    skillExtractBusy = (async () => {
      for (const workspaceId of await store.ids()) {
        if (shutdown.signal.aborted) break;
        await skillExtractor.tick(workspaceId, shutdown.signal);
      }
    })()
      .catch((error) => store.log.write("worker_maintenance_failed", { error }))
      .finally(() => {
        skillExtractBusy = undefined;
      });
  };
  skillExtractTick();
  const skillExtractTimer = setInterval(skillExtractTick, 60000);
  let hookBusy: Promise<void> | undefined;
  const hookTick = () => {
    if (!githubWebhooks || hookBusy || shutdown.signal.aborted) return;
    hookBusy = (async () => {
      const operators = new Map<string, string>();
      const dedicatedWorkspaces: { operatorId: string; workspaceId: string }[] =
        [];
      for (const core of await store.allCore()) {
        const w = {
          ...core,
          messages: [],
          runs: [],
          deliveries: [],
          audit: [],
        };
        if (
          !w.deletion &&
          (w.reviewBot?.settings.enabled || hasActiveGitHubNotifications(w))
        ) {
          if (await githubWebhooks.isDedicated(w.id)) {
            dedicatedWorkspaces.push({
              operatorId: w.operatorId,
              workspaceId: w.id,
            });
          } else {
            operators.set(w.operatorId, w.id);
          }
        }
      }
      for (const [operatorId, workspaceId] of operators) {
        if (shutdown.signal.aborted) break;
        await githubWebhooks.recover(operatorId, workspaceId);
      }
      for (const { operatorId, workspaceId } of dedicatedWorkspaces) {
        if (shutdown.signal.aborted) break;
        await githubWebhooks.recover(operatorId, workspaceId);
      }
    })()
      .catch(() => store.log.write("github_webhook_recovery_failed"))
      .finally(() => {
        hookBusy = undefined;
      });
  };
  hookTick();
  const hookTimer = setInterval(hookTick, 60000);
  return async () => {
    clearInterval(hookTimer);
    clearInterval(heartbeatTimer);
    clearInterval(runTimer);
    clearInterval(memoryTimer);
    clearInterval(skillExtractTimer);
    clearInterval(timer);
    clearInterval(codingTimer);
    clearInterval(githubTimer);
    clearInterval(menuTimer);
    clearInterval(reviewTimer);
    shutdown.abort();
    await outboxListener;
    await outboxWakeRunning;
    await Promise.all(immediateDeliveries);
    await runs.drain();
    await reviewBusy;
    await Promise.all([polling, boss.stop({ graceful: true, timeout: 10000 })]);
    await Promise.all([
      codingBusy,
      githubBusy,
      menuBusy,
      memoryBusy,
      skillExtractBusy,
      hookBusy,
    ]);
    await browser?.drain();
    while (busy) await new Promise((resolve) => setTimeout(resolve, 25));
    await heartbeatBusy;
    await store.pool.query("DELETE FROM worker_heartbeats WHERE id=$1", [id]);
  };
}
