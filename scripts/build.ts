import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

await mkdir("dist/web/assets", { recursive: true });
await rm("dist/web/assets/chunks", { recursive: true, force: true });

const [
  backend,
  pluginSupervisor,
  pluginJob,
  frontend,
  themeInit,
  styles,
  indexHtml,
  miniHtml,
  pkgRaw,
] = await Promise.all([
  Bun.build({
    entrypoints: [
      "src/server.ts",
      "src/worker.ts",
      "src/web-reader/web-reader-extract.ts",
      "src/coding/local/runner-server.ts",
      "src/coding/local/job.ts",
      "src/coding/local/native-phase.ts",
      "src/browser/browser-host.ts",
      "src/browser/browser-host-worker.ts",
      "scripts/browser-host-smoke.ts",
      "src/db/migrate.ts",
      "scripts/operator.ts",
      "scripts/evaluate.ts",
      "scripts/runtime-contract.ts",
      "scripts/register-webhook.ts",
      "scripts/code-truth-token.ts",
      "scripts/plugin-runner-token.ts",
    ],
    outdir: "dist",
    target: "node",
    packages: "external",
    naming: "[name].js",
  }),
  Bun.build({
    entrypoints: ["src/plugins/plugin-supervisor.ts"],
    outdir: "dist",
    naming: "plugin-supervisor.js",
    target: "node",
    format: "esm",
  }),
  Bun.build({
    entrypoints: ["src/plugins/sandbox-job.ts"],
    outdir: "dist",
    naming: "plugin-job.mjs",
    target: "node",
    format: "esm",
  }),
  Bun.build({
    entrypoints: ["web/app.tsx", "web/mini.tsx"],
    outdir: "dist/web/assets",
    target: "browser",
    minify: true,
    splitting: true,
    define: { "process.env.NODE_ENV": '"production"' },
    naming: {
      entry: "[name].[ext]",
      chunk: "chunks/[name]-[hash].[ext]",
      asset: "assets/[name]-[hash].[ext]",
    },
  }),
  Bun.build({
    entrypoints: ["web/theme-init.ts"],
    outdir: "dist/web/assets",
    target: "browser",
    minify: true,
    naming: "[name].[ext]",
  }),
  Bun.build({
    entrypoints: ["web/style.css", "web/mini.css"],
    outdir: "dist/web/assets",
    target: "browser",
    minify: true,
    naming: "[name].[ext]",
  }),
  readFile("web/index.html", "utf8"),
  readFile("web/mini.html", "utf8"),
  readFile("package.json", "utf8"),
  cp("src/agent/SOUL.md", "dist/SOUL.md"),
  cp("src/skills/telegram-widgets", "dist/telegram-widgets", {
    recursive: true,
  }),
  cp("web/assets/telo-mark.svg", "dist/web/assets/telo-mark.svg"),
]);

if (!backend.success)
  throw new AggregateError(backend.logs, "Backend build failed");
if (!pluginSupervisor.success)
  throw new AggregateError(
    pluginSupervisor.logs,
    "Plugin supervisor build failed",
  );
if (!pluginJob.success)
  throw new AggregateError(pluginJob.logs, "Plugin sandbox build failed");
if (!frontend.success)
  throw new AggregateError(frontend.logs, "Frontend build failed");
if (!themeInit.success)
  throw new AggregateError(themeInit.logs, "Theme init build failed");
if (!styles.success)
  throw new AggregateError(styles.logs, "Styles build failed");

const { version: appVersion } = JSON.parse(pkgRaw);
const assetNames = [
  "app.js",
  "theme-init.js",
  "style.css",
  "mini.js",
  "mini.css",
] as const;
const hashes = new Map(
  await Promise.all(
    assetNames.map(async (asset) => {
      const content = await readFile(`dist/web/assets/${asset}`);
      const version = createHash("sha256")
        .update(content)
        .digest("hex")
        .slice(0, 16);
      return [asset, version] as const;
    }),
  ),
);

let html = indexHtml.replace("__APP_VERSION__", appVersion);
for (const asset of ["app.js", "theme-init.js", "style.css"] as const) {
  html = html.replace(
    `/assets/${asset}`,
    `/assets/${asset}?v=${hashes.get(asset)}`,
  );
}
let mini = miniHtml;
for (const asset of ["mini.js", "mini.css"] as const) {
  mini = mini.replace(
    `/assets/${asset}`,
    `/assets/${asset}?v=${hashes.get(asset)}`,
  );
}
await Promise.all([
  writeFile("dist/web/index.html", html),
  writeFile("dist/web/mini.html", mini),
]);
