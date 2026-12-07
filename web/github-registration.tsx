import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  adminPath,
  workspacePath,
  workspaceSettingsPaths,
} from "../src/admin/paths.ts";
import { IconButton } from "./icon-button.tsx";
import { Modal, ModalActions } from "./modal.tsx";
import { Select } from "./select.tsx";

type Request = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
export type GitHubRegistrationStatus = "app-created" | "registration-failed";
type GitHubRegistrationMessage = {
  type: "github-app-registration";
  status: GitHubRegistrationStatus;
  workspaceId?: string;
};
const GITHUB_POPUP_CHANNEL = "telo-github-app-registration";

function isRegistrationMessage(
  value: unknown,
): value is GitHubRegistrationMessage {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    record.type === "github-app-registration" &&
    (record.status === "app-created" ||
      record.status === "registration-failed") &&
    (record.workspaceId === undefined || typeof record.workspaceId === "string")
  );
}

function openGitHubPopup(name: string): Window | null {
  const width = 960;
  const height = 760;
  const left = Math.max(
    0,
    Math.round(window.screenX + (window.outerWidth - width) / 2),
  );
  const top = Math.max(
    0,
    Math.round(window.screenY + (window.outerHeight - height) / 2),
  );
  return window.open(
    "",
    name,
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`,
  );
}

export function submitGitHubManifest(
  result: {
    url: string;
    manifest: object;
  },
  target?: string,
) {
  const form = document.createElement("form");
  form.method = "post";
  form.action = result.url;
  if (target) form.target = target;
  const manifest = document.createElement("input");
  manifest.type = "hidden";
  manifest.name = "manifest";
  manifest.value = JSON.stringify(result.manifest);
  form.append(manifest);
  document.body.append(form);
  form.submit();
  form.remove();
}

export function GitHubPopupCallback() {
  const [params] = useSearchParams();
  const status: GitHubRegistrationStatus =
    params.get("github") === "app-created"
      ? "app-created"
      : "registration-failed";
  const workspaceId = params.get("workspace") ?? undefined;
  const fallbackHref =
    status === "app-created" && workspaceId
      ? workspacePath(workspaceId, workspaceSettingsPaths.github, {
          query: { github: "app-created" },
        })
      : adminPath(workspaceSettingsPaths.github, undefined, {
          query: { github: status },
        });
  useEffect(() => {
    const message: GitHubRegistrationMessage = {
      type: "github-app-registration",
      status,
      ...(workspaceId ? { workspaceId } : {}),
    };
    let channel: BroadcastChannel | undefined;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(GITHUB_POPUP_CHANNEL);
        channel.postMessage(message);
      }
    } catch {
      // Ignore BroadcastChannel errors in restricted contexts.
    }
    try {
      window.opener?.postMessage(message, window.location.origin);
    } catch {
      // Ignore cross-origin opener errors if COOP detached the window.
    }
    window.close();
    return () => {
      channel?.close();
    };
  }, [status, workspaceId]);
  return (
    <main className="page">
      <section className="card">
        <h1>
          {status === "app-created"
            ? "GitHub App created"
            : "GitHub App setup did not complete"}
        </h1>
        <p className={status === "app-created" ? undefined : "notice"}>
          {status === "app-created"
            ? "You can close this window and return to Telo."
            : "Close this window and return to Telo to check the connection or try again."}
        </p>
        <div className="row">
          <button type="button" onClick={() => window.close()}>
            Close window
          </button>
          <a href={fallbackHref}>Return to Telo</a>
        </div>
      </section>
    </main>
  );
}

export function GitHubRegistration({
  request,
  endpoint,
  workspaceId,
  onError,
  onRegistered,
  source,
  dedicatedApp,
}: {
  request: Request;
  endpoint: string;
  workspaceId: string;
  onError: (error: unknown) => void;
  onRegistered?: (status: GitHubRegistrationStatus) => void;
  source?: "setup";
  dedicatedApp?: boolean;
}) {
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [owner, setOwner] = useState("personal");
  const [organization, setOrganization] = useState("");
  const [name, setName] = useState("telo");
  const [isPublic, setPublic] = useState(false);
  const flowActive = useRef(false);
  const onRegisteredRef = useRef(onRegistered);
  onRegisteredRef.current = onRegistered;
  const popupWatch = useRef<number | undefined>(undefined);
  const clearPopupWatch = useCallback(() => {
    if (popupWatch.current !== undefined) {
      window.clearInterval(popupWatch.current);
      popupWatch.current = undefined;
    }
  }, []);
  useEffect(() => {
    if (source === "setup") return;
    const handleResult = (payload: unknown) => {
      if (!flowActive.current || !isRegistrationMessage(payload)) return;
      if (payload.workspaceId && payload.workspaceId !== workspaceId) return;
      flowActive.current = false;
      clearPopupWatch();
      setBusy(false);
      setOpen(false);
      onRegisteredRef.current?.(payload.status);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handleResult(event.data);
    };
    window.addEventListener("message", onMessage);
    let channel: BroadcastChannel | undefined;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(GITHUB_POPUP_CHANNEL);
        channel.onmessage = (event) => handleResult(event.data);
      }
    } catch {
      // Fall back to window.postMessage if BroadcastChannel is unavailable.
    }
    return () => {
      clearPopupWatch();
      window.removeEventListener("message", onMessage);
      channel?.close();
    };
  }, [clearPopupWatch, source, workspaceId]);
  const openCreation = () => {
    setOwner("personal");
    setOrganization("");
    setName("telo");
    setPublic(false);
    setError("");
    setOpen(true);
  };
  return (
    <>
      {source === "setup" ? (
        <button
          type="button"
          aria-label="Create GitHub App"
          onClick={openCreation}
        >
          New
        </button>
      ) : (
        <IconButton
          icon="add"
          label="Create GitHub App"
          showLabel
          onClick={openCreation}
        />
      )}
      {open && (
        <Modal
          title="Create GitHub App"
          busy={busy}
          onClose={() => setOpen(false)}
        >
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setError("");
              const usePopup = source !== "setup";
              const popupName = usePopup
                ? `telo-github-app-${Date.now()}`
                : undefined;
              const popup = popupName ? openGitHubPopup(popupName) : null;
              if (popup) {
                try {
                  popup.document.title = "Create GitHub App";
                  if (popup.document.body) {
                    popup.document.body.textContent = "Opening GitHub…";
                  }
                } catch {
                  // Ignore if the browser restricts early document access.
                }
              }
              try {
                const requestSource =
                  source ?? (popup ? ("popup" as const) : undefined);
                const result = await request<{ url: string; manifest: object }>(
                  `${endpoint}/register`,
                  "POST",
                  {
                    owner,
                    name,
                    public: isPublic,
                    ...(requestSource ? { source: requestSource } : {}),
                    ...(owner === "organization" ? { organization } : {}),
                  },
                );
                if (popup && popupName) {
                  flowActive.current = true;
                  submitGitHubManifest(result, popupName);
                  popup.focus();
                  clearPopupWatch();
                  popupWatch.current = window.setInterval(() => {
                    if (popup.closed) {
                      clearPopupWatch();
                      setBusy(false);
                    }
                  }, 500);
                } else {
                  submitGitHubManifest(result);
                }
              } catch (error) {
                popup?.close();
                setError((error as Error).message);
                onError(error);
                setBusy(false);
              }
            }}
          >
            <p>
              Confirm creation on GitHub with read and write access to
              repository code, issues and pull requests for coding tasks. The
              App also reads organization members for member account selection.
              Webhooks for PR reviews and tagged requests are preconfigured for
              deployments with a public HTTPS domain.{" "}
              {dedicatedApp
                ? "This App will belong only to this workspace."
                : "It will be available to your workspaces; each workspace chooses its own repositories."}
            </p>
            <fieldset disabled={busy} className="plugin-fields">
              <label className="field">
                <span>App name</span>
                <input
                  required
                  maxLength={34}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="field" htmlFor="github-app-owner">
                <span>App owner</span>
                <Select
                  id="github-app-owner"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                >
                  <option value="organization">Organization</option>
                  <option value="personal">Personal account</option>
                </Select>
              </label>
              {owner === "organization" && (
                <label className="field">
                  <span>GitHub organization</span>
                  <input
                    required
                    maxLength={39}
                    pattern="[a-zA-Z0-9][a-zA-Z0-9-]*"
                    placeholder="your-org"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value.trim())}
                  />
                </label>
              )}
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setPublic(e.target.checked)}
                />
                Allow installation on other GitHub accounts
              </label>
              <p className="muted">
                Leave unchecked for use only on the selected owner account.
                Enable it if a personally owned App needs access to an
                organization’s repositories.
              </p>
              <ModalActions>
                <button type="submit">
                  {busy ? "Opening GitHub…" : "Continue to GitHub"}
                </button>
              </ModalActions>
            </fieldset>
          </form>
        </Modal>
      )}
    </>
  );
}
