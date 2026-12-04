-- Existing workspaces keep their original bot and Telegram conversation history.
-- A row with no identity is an additional workspace awaiting its own bot.
CREATE TABLE workspace_telegram_bots (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  bot jsonb,
  credential text,
  webhook_secret text,
  webhook_ready boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  CHECK ((bot IS NULL) = (credential IS NULL)),
  CHECK ((bot IS NULL) = (webhook_secret IS NULL))
);
CREATE UNIQUE INDEX workspace_telegram_bot_identity ON workspace_telegram_bots ((bot->>'id'));

CREATE VIEW legacy_telegram_workspaces AS
  SELECT w.* FROM workspaces w WHERE NOT EXISTS
  (SELECT 1 FROM workspace_telegram_bots b WHERE b.workspace_id=w.id);
