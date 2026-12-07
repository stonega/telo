import { useState } from "react";
import {
  Action,
  api,
  Notice,
  type Progress,
  useData,
} from "../admin-shared.tsx";
import { IconButton } from "../icon-button.tsx";
import { Modal, ModalActions } from "../modal.tsx";
import { ModelConfiguration } from "../model-providers.tsx";
import { Skeleton } from "../skeleton.tsx";
import { SwitchRow } from "../switch-row.tsx";
import { TelegramBotDialog } from "../telegram-bot-dialog.tsx";
import { ErrorToast, useToast } from "../toast.tsx";

export function BotSettings({ id }: { id: string }) {
  const progress = useData<Progress>("/api/setup/progress");
  const workspace = progress.data?.workspaces?.find(
    (item) => item.id === id && !item.deleted,
  );
  const connection = workspace?.telegram;
  const bot = connection
    ? connection.bot
    : workspace
      ? progress.data?.bot
      : undefined;
  const endpoint = "/api/admin/operator/bot-settings";
  const query = connection ? `?workspace=${encodeURIComponent(id)}` : "";
  const webhook = progress.data?.telegramTransport === "webhook";
  const webhookReady = connection?.webhookReady ?? progress.data?.webhookReady;
  const actionsReady = !!workspace && !progress.loading && !progress.error;
  const [editingConnection, setEditingConnection] = useState(false);
  const [botDraft, setBotDraft] = useState<{
    version: number;
    canJoinGroups: boolean;
    visibleAll: boolean;
    hasTopicsEnabled: boolean;
    allowsUsersToCreateTopics: boolean;
    hasTopicSidebar: boolean;
  }>();
  const [botError, setBotError] = useState("");
  const [botSyncError, setBotSyncError] = useState("");
  const [syncingBot, setSyncingBot] = useState(false);
  const notify = useToast();
  const closeEditor = () => setBotDraft(undefined);
  const options = [
    ["Primary username", bot && `@${bot.username}`],
    [
      "Active usernames",
      bot &&
        (bot.activeUsernames?.length
          ? bot.activeUsernames.map((name) => `@${name}`).join(", ")
          : `@${bot.username}`),
    ],
    [
      "Group privacy mode",
      bot &&
        (bot.visibleAll
          ? "Disabled (sees all group messages)"
          : "Enabled (directed messages only)"),
    ],
    [
      "Join groups",
      bot && settingLabel(bot.canJoinGroups, "Allowed", "Disabled"),
    ],
    [
      "Private chat topics",
      bot && settingLabel(bot.hasTopicsEnabled, "Enabled", "Disabled"),
    ],
    [
      "Topic sidebar",
      bot && settingLabel(bot.hasTopicSidebar, "Shown", "Hidden"),
    ],
  ];
  return (
    <>
      <ErrorToast message={progress.error || botSyncError}>
        <button
          type="button"
          className="toast-retry"
          disabled={progress.loading || syncingBot}
          onClick={() => {
            if (progress.error) progress.reload();
            else void sync();
          }}
        >
          Retry
        </button>
      </ErrorToast>
      <section
        className="card settings-summary"
        aria-labelledby="telegram-connection"
        aria-busy={progress.loading}
      >
        <div className="card-heading">
          <div className="row">
            <h2 id="telegram-connection">Telegram connection</h2>
            {bot ? (
              <span className="pill good">Configured</span>
            ) : progress.loading ? (
              <Skeleton width="7em" />
            ) : workspace && !progress.error ? (
              <span className="pill">Not configured</span>
            ) : null}
          </div>
          {bot ? (
            <IconButton
              icon="edit"
              label="Edit bot connection"
              showLabel
              disabled={!actionsReady}
              onClick={() => setEditingConnection(true)}
            />
          ) : (
            <button
              type="button"
              disabled={!actionsReady}
              onClick={() => setEditingConnection(true)}
            >
              Set token
            </button>
          )}
        </div>
        <p className="muted">
          {!workspace && !progress.loading ? (
            "Bot details unavailable."
          ) : bot ? (
            <>
              <a
                href={`https://t.me/${encodeURIComponent(bot.username)}`}
                target="_blank"
                rel="noreferrer"
              >
                @{bot.username}
              </a>
              {" · "}
              {webhook
                ? webhookReady
                  ? "Webhook registered"
                  : "Webhook not registered"
                : "Polling"}
            </>
          ) : (
            "Manage the bot token, Mini App URL and message delivery."
          )}
        </p>
      </section>
      <section
        className="card settings-summary"
        aria-labelledby="telegram-bot-settings"
        aria-busy={progress.loading || syncingBot}
      >
        <div className="card-heading">
          <h2 id="telegram-bot-settings">Telegram bot settings</h2>
          <div className="row settings-heading-actions">
            <button
              type="button"
              className="secondary"
              disabled={!actionsReady || !bot || syncingBot}
              onClick={() => void sync()}
            >
              {syncingBot ? "Syncing…" : "Sync"}
            </button>
            <IconButton
              icon="edit"
              label="Edit bot settings"
              showLabel
              disabled={!actionsReady || !bot || syncingBot}
              onClick={() => {
                if (!bot || !progress.data) return;
                setBotError("");
                setBotDraft({
                  version: connection?.version ?? progress.data.version,
                  canJoinGroups: bot.canJoinGroups ?? true,
                  visibleAll: bot.visibleAll,
                  hasTopicsEnabled: bot.hasTopicsEnabled ?? false,
                  allowsUsersToCreateTopics:
                    bot.allowsUsersToCreateTopics ?? false,
                  hasTopicSidebar: bot.hasTopicSidebar ?? false,
                });
              }}
            />
          </div>
        </div>
        {bot || progress.loading ? (
          <dl className="plugin-summary">
            {options.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? <Skeleton width="6em" />}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="muted">
            {workspace && !progress.error
              ? "Set a bot token to manage its Telegram settings."
              : "Telegram settings are unavailable."}
          </p>
        )}
      </section>
      <ModelConfiguration
        mode="workspace"
        request={api}
        workspaceId={id}
        legacyModel={progress.data?.model}
      />
      {editingConnection && (
        <TelegramBotDialog
          workspaceId={id}
          progress={progress}
          onClose={() => setEditingConnection(false)}
        />
      )}
      {botDraft && (
        <Modal title="Telegram bot settings" onClose={closeEditor}>
          <p className="muted">
            Updates are applied directly through Telegram&apos;s Bot API
            (setMySettings) without changing callback query mode.
          </p>
          <div className="telegram-setting-options">
            <SwitchRow
              label="Allow adding bot to groups"
              checked={botDraft.canJoinGroups}
              onChange={(canJoinGroups) =>
                setBotDraft({ ...botDraft, canJoinGroups })
              }
            />
            <SwitchRow
              label="Disable group privacy mode (see all group messages)"
              checked={botDraft.visibleAll}
              onChange={(visibleAll) =>
                setBotDraft({ ...botDraft, visibleAll })
              }
            />
            <SwitchRow
              label="Enable topics in private chats"
              checked={botDraft.hasTopicsEnabled}
              onChange={(hasTopicsEnabled) =>
                setBotDraft({
                  ...botDraft,
                  hasTopicsEnabled,
                  allowsUsersToCreateTopics:
                    hasTopicsEnabled && botDraft.allowsUsersToCreateTopics,
                  hasTopicSidebar: hasTopicsEnabled && botDraft.hasTopicSidebar,
                })
              }
            />
            <SwitchRow
              label="Allow users to create and delete private topics"
              disabled={!botDraft.hasTopicsEnabled}
              checked={botDraft.allowsUsersToCreateTopics}
              onChange={(allowsUsersToCreateTopics) =>
                setBotDraft({ ...botDraft, allowsUsersToCreateTopics })
              }
            />
            <SwitchRow
              label="Show private topics in a sidebar"
              disabled={!botDraft.hasTopicsEnabled}
              checked={botDraft.hasTopicSidebar}
              onChange={(hasTopicSidebar) =>
                setBotDraft({ ...botDraft, hasTopicSidebar })
              }
            />
          </div>
          {botError && <Notice error>{botError}</Notice>}
          <ModalActions>
            <Action
              onError={setBotError}
              onClick={async () => {
                setBotError("");
                await api(`${endpoint}${query}`, "PUT", botDraft);
                closeEditor();
                notify("Telegram bot settings updated.");
                progress.reload();
              }}
            >
              Save settings
            </Action>
          </ModalActions>
        </Modal>
      )}
    </>
  );

  async function sync() {
    if (!actionsReady || !bot || syncingBot) return;
    setSyncingBot(true);
    setBotSyncError("");
    try {
      await api(`${endpoint}/sync${query}`, "POST");
      progress.reload();
      notify("Bot settings synced from Telegram.");
    } catch (error) {
      setBotSyncError((error as Error).message);
    } finally {
      setSyncingBot(false);
    }
  }
}

function settingLabel(value: boolean | undefined, yes: string, no: string) {
  return value === undefined ? "Not synced" : value ? yes : no;
}
