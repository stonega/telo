import { api, Notice } from "./admin-shared.tsx";

export async function registerTelegramWebhook(workspaceId?: string) {
  try {
    await api(
      workspaceId
        ? `/api/setup/workspaces/${workspaceId}/telegram/webhook`
        : "/api/setup/webhook",
      "POST",
      {},
    );
  } catch (error) {
    if (error instanceof Error && /^[a-z_]+$/.test(error.message))
      throw new Error(registrationMessage(error.message));
    throw error;
  }
}

function registrationMessage(code: string) {
  switch (code) {
    case "https_origin_required":
      return "Set a public HTTPS address in Site domain before registering the webhook.";
    case "telegram_destination_rejected":
      return "Telegram rejected the webhook address. Check its public DNS and HTTPS configuration, then retry.";
    case "telegram_unauthorized":
      return "Telegram rejected the bot token. Save a valid token from @BotFather.";
    case "version_conflict":
      return "The bot or site settings changed. Check the current settings and retry.";
    case "telegram_rate_limited":
      return "Telegram is limiting registration requests. Wait a moment, then retry.";
    case "webhook_verification_failed":
      return "Telegram did not confirm the webhook address. Retry registration.";
    default:
      return "Could not confirm registration with Telegram. Check the HTTPS address and try again.";
  }
}

export type TelegramWebhookError = {
  code?: string;
  message?: string;
  tokenSaved?: boolean;
};

export function TelegramWebhookStatus({
  registered,
  busy,
  disabled,
  error,
  onRegister,
}: {
  registered: boolean;
  busy: boolean;
  disabled?: boolean;
  error?: TelegramWebhookError;
  onRegister: () => void;
}) {
  return (
    <>
      <p role="status" className="muted">
        Webhook: {registered ? "Registered" : "Not registered"}
      </p>
      {error && (
        <Notice error>
          {error.tokenSaved && "Bot token saved. "}
          {error.code ? registrationMessage(error.code) : error.message}
        </Notice>
      )}
      <button
        type="button"
        className="secondary"
        disabled={busy || disabled}
        onClick={onRegister}
      >
        {busy
          ? "Registering…"
          : error
            ? "Retry webhook registration"
            : registered
              ? "Re-register webhook"
              : "Register Telegram webhook"}
      </button>
    </>
  );
}
