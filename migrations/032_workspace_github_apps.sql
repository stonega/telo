-- Existing workspaces keep their operator's GitHub App and webhook URL.
-- A row with NULL credentials is an additional workspace awaiting its own GitHub App.
CREATE TABLE workspace_github_apps (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id bigint,
  credentials text,
  webhook_secret text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((app_id IS NULL) = (credentials IS NULL))
);
CREATE UNIQUE INDEX workspace_github_app_identity ON workspace_github_apps (app_id) WHERE app_id IS NOT NULL;

CREATE TABLE workspace_github_webhook_recovery (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id bigint NOT NULL,
  next_at timestamptz NOT NULL DEFAULT now(),
  cursor text,
  attempts jsonb NOT NULL DEFAULT '{}'::jsonb
);
