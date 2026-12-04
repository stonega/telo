import { z } from "zod";
import { config } from "../src/config.ts";
import { database } from "../src/db/pool.ts";
import { Store } from "../src/db/repositories.ts";
import { requireThat } from "../src/domain.ts";
import { SetupService } from "../src/setup/service.ts";

// Deliberate operator command. Never run by migrations, startup, tests or Compose.
requireThat(
  process.env.REGISTER_STAGING_WEBHOOK === "yes",
  "Set REGISTER_STAGING_WEBHOOK=yes for your dedicated staging bot.",
);
const cfg = config();
const pool = database(cfg.DATABASE_URL);
const store = new Store(pool, undefined, cfg.ENCRYPTION_KEY);
try {
  const workspaceId = z
    .uuid()
    .optional()
    .parse(process.env.TELEGRAM_WORKSPACE_ID);
  const row = (
    await pool.query(
      `SELECT a.id,a.username,a.telegram_id FROM admins a WHERE a.operator=true
       AND ($1::uuid IS NULL OR EXISTS (SELECT 1 FROM workspaces w WHERE w.id=$1 AND w.operator_id=a.id))
       ORDER BY a.id LIMIT 1`,
      [workspaceId ?? null],
    )
  ).rows[0];
  requireThat(row, "claim_setup_first");
  const result = await new SetupService(
    store,
    cfg.ENCRYPTION_KEY,
    cfg.PUBLIC_ORIGIN,
    undefined,
    cfg.TELEGRAM_TRANSPORT,
  ).register(
    {
      id: row.id,
      username: row.username,
      telegramId: row.telegram_id,
      operator: true,
    },
    workspaceId,
  );
  process.stdout.write(`${JSON.stringify(result)}\n`);
} finally {
  await pool.end();
}
