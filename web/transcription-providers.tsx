import { useState } from "react";
import {
  type TranscriptionCatalog,
  type TranscriptionProviderView,
  type TranscriptionType,
  transcriptionDefaultModels,
  transcriptionLabels,
  transcriptionTypes,
} from "../src/transcription/config.ts";
import { IconButton } from "./icon-button.tsx";
import { Modal, ModalActions } from "./modal.tsx";
import { modelError } from "./model-errors.ts";
import { Select } from "./select.tsx";
import { SkeletonRows } from "./skeleton.tsx";
import { useToast } from "./toast.tsx";

type Request = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
const providerNames = new Intl.ListFormat("en", { type: "disjunction" }).format(
  transcriptionTypes.map((type) => transcriptionLabels[type]),
);
const path = "/api/admin/operator/transcription-providers";

export function TranscriptionProvidersPanel({
  request,
  catalog,
  busy,
  onPending,
  onSaved,
}: {
  request: Request;
  catalog?: TranscriptionCatalog;
  busy: boolean;
  onPending: (pending: boolean) => void;
  onSaved: (catalog: TranscriptionCatalog) => void;
}) {
  const [draft, setDraft] = useState<{
    original?: TranscriptionProviderView;
    type: TranscriptionType;
    version: number;
  }>();
  const [removing, setRemoving] = useState<TranscriptionProviderView>();
  const [error, setError] = useState("");
  const notify = useToast();

  return (
    <>
      <section
        className="card model-settings-card"
        aria-label="Transcription providers"
        aria-busy={!catalog}
      >
        <div className="card-heading">
          <h2>Transcription providers</h2>
          <IconButton
            icon="add"
            label="New transcription provider"
            showLabel
            disabled={!catalog || busy}
            onClick={() => {
              if (catalog) {
                setError("");
                setDraft({ type: "openai", version: catalog.version });
              }
            }}
          />
        </div>
        <p className="muted">
          Add an API key for {providerNames} to transcribe Telegram voice notes
          and audio recordings, then select the provider in Workspace settings.
        </p>
        {!catalog ? (
          <SkeletonRows label="Transcription providers" />
        ) : catalog.providers.length ? (
          <ul className="settings-list">
            {catalog.providers.map((p) => (
              <li className="settings-item model-provider-item" key={p.id}>
                <div className="settings-item-details">
                  <h3>{p.name}</h3>
                  <p className="muted">
                    {transcriptionLabels[p.type]} ·{" "}
                    {p.model || transcriptionDefaultModels[p.type]} · API key
                    configured
                  </p>
                </div>
                <div className="row">
                  <IconButton
                    icon="edit"
                    label={`Edit transcription provider ${p.name}`}
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setDraft({
                        original: p,
                        type: p.type,
                        version: catalog.version,
                      });
                    }}
                  />
                  <IconButton
                    icon="delete"
                    label={`Remove transcription provider ${p.name}`}
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setRemoving(p);
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            No transcription providers yet. Choose New to add one.
          </p>
        )}
      </section>
      {draft && (
        <Modal
          title={
            draft.original
              ? "Edit transcription provider"
              : "New transcription provider"
          }
          busy={busy}
          onClose={() => setDraft(undefined)}
        >
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              const values = new FormData(event.currentTarget);
              const key = String(values.get("apiKey") ?? "").trim();
              const model = String(values.get("model") ?? "").trim();
              onPending(true);
              setError("");
              try {
                const result = await request<TranscriptionCatalog>(
                  path,
                  "PUT",
                  {
                    version: draft.version,
                    id: draft.original?.id,
                    name: values.get("name"),
                    type: draft.type,
                    model: model || null,
                    ...(key ? { apiKey: key } : {}),
                  },
                );
                onSaved(result);
                setDraft(undefined);
                notify("Transcription provider saved.");
              } catch (error) {
                setError(modelError(error));
              } finally {
                onPending(false);
              }
            }}
          >
            <fieldset className="plugin-fields" disabled={busy}>
              <label className="field">
                <span>Provider name</span>
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={draft.original?.name ?? ""}
                  placeholder="Voice transcription"
                />
              </label>
              <label className="field" htmlFor="transcription-provider-type">
                <span>Transcription provider type</span>
                <Select
                  id="transcription-provider-type"
                  aria-label="Transcription provider type"
                  value={draft.type}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      type: e.target.value as TranscriptionType,
                    })
                  }
                >
                  {transcriptionTypes.map((type) => (
                    <option key={type} value={type}>
                      {transcriptionLabels[type]}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field">
                <span>Model (optional)</span>
                <input
                  key={`model-${draft.type}`}
                  name="model"
                  maxLength={120}
                  defaultValue={
                    draft.original?.type === draft.type
                      ? (draft.original.model ?? "")
                      : ""
                  }
                  placeholder={`Default (${transcriptionDefaultModels[draft.type]})`}
                />
              </label>
              <label className="field">
                <span>API key</span>
                <input
                  key={draft.type}
                  name="apiKey"
                  type="password"
                  autoComplete="new-password"
                  maxLength={8192}
                  required={
                    !draft.original || draft.original.type !== draft.type
                  }
                  placeholder={
                    draft.original?.type === draft.type
                      ? "Leave blank to keep saved key"
                      : "Provider API key"
                  }
                />
              </label>
              <p className="muted">
                The API key is encrypted and never shown after saving.
                Transcription requests are billed by the provider separately
                from model token budgets.
              </p>
              {error && (
                <p className="notice" role="alert">
                  {error}
                </p>
              )}
              <ModalActions>
                <button type="submit">
                  {busy ? "Saving…" : "Save transcription provider"}
                </button>
              </ModalActions>
            </fieldset>
          </form>
        </Modal>
      )}
      {removing && (
        <Modal
          title="Remove transcription provider"
          busy={busy}
          onClose={() => setRemoving(undefined)}
        >
          <p>
            Remove {removing.name}? Choose another transcription provider or
            disable transcription in each chat model using it first.
          </p>
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          <ModalActions>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={async () => {
                if (!catalog || busy) return;
                onPending(true);
                setError("");
                try {
                  onSaved(
                    await request<TranscriptionCatalog>(
                      `${path}/${removing.id}`,
                      "DELETE",
                      { version: catalog.version },
                    ),
                  );
                  setRemoving(undefined);
                  notify("Transcription provider removed.");
                } catch (error) {
                  setError(modelError(error));
                } finally {
                  onPending(false);
                }
              }}
            >
              {busy ? "Removing…" : "Remove provider"}
            </button>
          </ModalActions>
        </Modal>
      )}
    </>
  );
}
