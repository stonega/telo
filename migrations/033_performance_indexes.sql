CREATE INDEX IF NOT EXISTS workspace_runs_active
  ON workspace_runs(status)
  WHERE status IN ('queued', 'running');
CREATE INDEX IF NOT EXISTS workspace_runs_id
  ON workspace_runs(id);
CREATE INDEX IF NOT EXISTS inbox_accepted_at
  ON inbox(accepted_at);
CREATE INDEX IF NOT EXISTS plugin_notification_events_created_at
  ON plugin_notification_events(created_at);
CREATE INDEX IF NOT EXISTS workspace_automation_events_created_at
  ON workspace_automation_events(created_at);
CREATE INDEX IF NOT EXISTS sessions_expires_at
  ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS auth_limits_expires_at
  ON auth_limits(expires_at);
