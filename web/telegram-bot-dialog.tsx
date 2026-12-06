import { useState } from "react";
import {
  Action,
  api,
  Field,
  Notice,
  type Progress,
  useData,
} from "./admin-shared.tsx";
import { Modal, ModalActions } from "./modal.tsx";
import { ServiceUrl } from "./service-url.tsx";
import { Skeleton } from "./skeleton.tsx";
import {
  registerTelegramWebhook,
  type TelegramWebhookError,
  TelegramWebhookStatus,
} from "./telegram-webhook.tsx";
import { useToast } from "./toast.tsx";

export function TelegramBotDialog({
  workspaceId,
  onClose,
  onUpdated,
}: {
  workspaceId: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const {
    data,
    error: loadError,
    loading,
    reload,
  } = useData<Progress>("/api/setup/progress");
  const workspace = data?.workspaces.find(
    (w) => w.id === workspaceId && !w.deleted,
  );
  const connection = workspace?.telegram;
  const bot = connection ? connection.bot : data?.bot;
  const webhookMode = data?.telegramTransport === "webhook";
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<"save" | "register">();
  const [registrationError, setRegistrationError] =
    useState<TelegramWebhookError>();
  const notify = useToast();
  return (
    <Modal title="Manage Telegram bot" onClose={onClose} busy={!!pending}>
      <div className="telegram-bot-settings" aria-busy={loading || !!pending}>
        <p>
          {!data ? (
            loadError ? (
              "Bot details unavailable."
            ) : (
              <Skeleton width="14rem" />
            )
          ) : !workspace ? (
            "This workspace is unavailable."
          ) : bot ? (
            `Current bot: @${bot.username}`
          ) : (
            "No bot configured."
          )}
        </p>
        {loadError && (
          <>
            <Notice error>{loadError}</Notice>
            <Action loading={loading} onClick={async () => reload()}>
              Try again
            </Action>
          </>
        )}
        {workspace && bot && (
          <div className="telegram-bot-settings">
            <p className="muted">
              In BotFather, set this bot’s Main Mini App URL to the address
              below.
            </p>
            <dl className="service-urls">
              <ServiceUrl
                label="Mini App URL"
                value={data?.telegramMiniAppUrl}
              />
              {webhookMode && (
                <ServiceUrl
                  label="Telegram webhook"
                  value={connection?.webhookUrl ?? data?.telegramWebhookUrl}
                />
              )}
            </dl>
            {webhookMode ? (
              <TelegramWebhookStatus
                registered={connection?.webhookReady ?? !!data?.webhookReady}
                busy={pending === "register"}
                disabled={loading || !!loadError || pending === "save"}
                error={registrationError}
                onRegister={async () => {
                  setPending("register");
                  setRegistrationError(undefined);
                  try {
                    await registerTelegramWebhook(
                      connection ? workspaceId : undefined,
                    );
                    notify("Telegram webhook registered.");
                    reload();
                    onUpdated();
                  } catch (cause) {
                    setRegistrationError({
                      message:
                        cause instanceof Error
                          ? cause.message
                          : "Could not register the Telegram webhook.",
                      tokenSaved: registrationError?.tokenSaved,
                    });
                  } finally {
                    setPending(undefined);
                  }
                }}
              />
            ) : (
              <p className="muted">
                Telegram uses polling. No webhook is needed.
              </p>
            )}
          </div>
        )}
        <form
          className="telegram-bot-settings"
          aria-busy={pending === "save"}
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              pending ||
              loading ||
              loadError ||
              !data ||
              !workspace ||
              !token.trim()
            )
              return;
            setPending("save");
            setError("");
            setRegistrationError(undefined);
            try {
              const result = await api<Progress>(
                connection
                  ? `/api/setup/workspaces/${workspaceId}/telegram`
                  : "/api/admin/operator/credentials",
                "PUT",
                {
                  version: connection?.version ?? data.version,
                  botToken: token.trim(),
                },
              );
              setToken("");
              onUpdated();
              if (result.webhookRegistrationError) {
                setRegistrationError({
                  code: result.webhookRegistrationError,
                  tokenSaved: true,
                });
                reload();
              } else {
                notify("Telegram bot token saved.");
                onClose();
              }
            } catch (cause) {
              const message =
                cause instanceof Error
                  ? cause.message
                  : "Could not save bot token.";
              setError(message);
              if (message.includes("version_conflict")) reload();
            } finally {
              setPending(undefined);
            }
          }}
        >
          <Field label="New bot token">
            <input
              type="text"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={token}
              disabled={!workspace || !!loadError || loading}
              onChange={(event) => {
                setToken(event.target.value);
                setError("");
              }}
              placeholder="Paste your BotFather token"
              required
            />
          </Field>
          <p className="muted">
            {bot && "Use a new token for the same bot. "}
            {webhookMode &&
              "Saving the token also registers this bot’s webhook. "}
            The bot activates when Telegram reception, the model and skills are
            ready.
          </p>
          {error && <Notice error>{error}</Notice>}
          <ModalActions>
            <button
              type="submit"
              disabled={!workspace || !!loadError || loading || !token.trim()}
            >
              {pending === "save" ? "Saving…" : "Save token"}
            </button>
          </ModalActions>
        </form>
      </div>
    </Modal>
  );
}
