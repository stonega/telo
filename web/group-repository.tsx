import { useContext, useEffect, useState } from "react";
import {
  type Chat,
  type GroupRepository,
  groupTargets,
} from "../src/domain.ts";
import { ModalActions, ModalPending } from "./modal.tsx";
import { Skeleton } from "./skeleton.tsx";
import { SwitchRow } from "./switch-row.tsx";

type Request = <T>(
  path: string,
  method?: string,
  body?: unknown,
  signal?: AbortSignal,
) => Promise<T>;
type RepositoryData = {
  revision: number;
  binding?: GroupRepository;
  available: boolean;
  delegateAdmins?: boolean;
  groupRule?: string;
  repositories: { id: number; full_name: string; private: boolean }[];
};

function message(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  if (code.startsWith("version_conflict"))
    return "The group settings changed. Reload the saved settings before trying again.";
  return (
    (
      {
        instruction_contains_secret:
          "Remove credentials from the group instruction before saving.",
        group_repository_unavailable:
          "This repository is unavailable. Choose an active repository connected to this workspace.",
        access_denied: "You no longer have permission to change this group.",
      } as Record<string, string>
    )[code] ?? "Could not update group settings. Try again."
  );
}

export function GroupRepositoryEditor({
  id,
  chat,
  request,
  onSaved,
}: {
  id: string;
  chat: Chat;
  request: Request;
  onSaved: () => void;
}) {
  const [data, setData] = useState<RepositoryData>();
  const [selection, setSelection] = useState<number[]>();
  const [delegate, setDelegate] = useState(false);
  const [rule, setRule] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const pending = useContext(ModalPending);
  const path = `/api/admin/workspaces/${id}/chats/${chat.id}/repository`;
  useEffect(() => {
    void generation;
    const abort = new AbortController();
    setLoading(true);
    setError("");
    request<RepositoryData>(path, "GET", undefined, abort.signal)
      .then((value) => {
        if (abort.signal.aborted) return;
        setData(value);
        setSearch("");
        setSelection(undefined);
        setDelegate(!!value.delegateAdmins);
        setRule(value.groupRule ?? "");
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setError("Could not load group repositories. Try again.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [request, path, generation]);
  const saved = data?.binding ? groupTargets(data.binding) : [];
  const selected = new Set(selection ?? saved.map((r) => r.repositoryId));
  const available = data?.repositories ?? [];
  const currentIds = new Set(available.map((r) => r.id));
  const missing = saved.filter(
    (r) => selected.has(r.repositoryId) && !currentIds.has(r.repositoryId),
  );
  const options = available
    .filter((r) =>
      r.full_name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  const disabled = !data || loading || saving;
  function toggle(id: number) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelection([...next]);
  }
  return (
    <form
      className="group-link-details"
      aria-label="Group settings"
      aria-busy={loading || saving}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!data || loading || saving) return;
        setSaving(true);
        pending?.(true);
        setError("");
        try {
          await request(path, "PUT", {
            revision: data.revision,
            repositoryIds: selection,
            delegateAdmins: delegate,
            groupRule: rule.trim(),
          });
          onSaved();
        } catch (error) {
          setError(message(error));
        } finally {
          setSaving(false);
          pending?.(false);
        }
      }}
    >
      <h3>Group settings</h3>
      {!data && loading && (
        <span role="status" aria-label="Saved group settings">
          <Skeleton />
        </span>
      )}
      <label>
        Default group instruction
        <textarea
          rows={3}
          maxLength={2000}
          value={rule}
          disabled={disabled || !chat.active}
          onChange={(event) => setRule(event.target.value)}
          placeholder="How should the bot respond in this group?"
        />
      </label>
      <p className="muted">
        Applies to new conversations and replies in every topic of this group.
        Leave blank to remove it. Workspace instructions still apply.
      </p>
      <SwitchRow
        label="Allow Telegram admins to manage this group"
        checked={delegate}
        disabled={!chat.active || disabled}
        onChange={setDelegate}
      />
      <p className="muted">
        Active workspace members who administer this Telegram group can change
        message collection and the group instruction after confirmation.
      </p>
      <h3>Repository feedback</h3>
      <p className="muted">
        All selected repositories apply equally across topics. With more than
        one, name the repository to change. Implementation requires verified
        GitHub write access.
      </p>
      {data && !data.available && (
        <p role="status">
          The saved binding is unavailable. Remove unavailable repositories or
          select them again after reconnecting. You can still edit the
          instruction.
        </p>
      )}
      {data && !available.length && (
        <p>
          No active repositories are connected. Select repositories in the
          GitHub plugin first.
        </p>
      )}
      {available.length > 0 && (
        <label>
          Search repositories
          <input
            type="search"
            value={search}
            disabled={disabled}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      )}
      {(available.length > 0 || missing.length > 0) && (
        <fieldset className="group-repositories" disabled={disabled}>
          <legend>Repositories ({selected.size} selected)</legend>
          {missing.map((repo) => (
            <label key={repo.repositoryId} className="checkbox">
              <input
                type="checkbox"
                checked
                onChange={() => toggle(repo.repositoryId)}
              />
              {repo.full_name} (unavailable)
            </label>
          ))}
          {options.map((r) => (
            <label key={r.id} className="checkbox">
              <input
                type="checkbox"
                checked={selected.has(r.id)}
                disabled={!chat.active && !selected.has(r.id)}
                onChange={() => toggle(r.id)}
              />
              {r.full_name}
              {r.private ? " (private)" : ""}
            </label>
          ))}
          {!options.length && !missing.length && (
            <p className="muted">No repositories match your search.</p>
          )}
        </fieldset>
      )}
      {available.some((r) => r.private) && (
        <p className="muted">
          Private repositories require the requester's linked GitHub access.
          Everyone in the group can see the replies.
        </p>
      )}
      <p className="muted">Saving changes stops earlier group work.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {error && (
        <div className="row">
          <button
            type="button"
            className="secondary"
            disabled={saving || loading}
            onClick={() => setGeneration((v) => v + 1)}
          >
            Reload saved settings
          </button>
        </div>
      )}
      <ModalActions>
        <button
          type="submit"
          disabled={
            disabled ||
            (selection !== undefined &&
              (missing.length > 0 || (!chat.active && selected.size > 0)))
          }
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </ModalActions>
    </form>
  );
}
