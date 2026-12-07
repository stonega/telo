import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";

const root = process.cwd();
const tsc = resolve(root, "node_modules/typescript/bin/tsc");

const slices: Array<{ name: string; include: string[] }> = [
  {
    name: "src",
    include: [
      resolve(root, "src/**/*.ts"),
      resolve(root, "scripts/**/*.ts"),
      resolve(root, "deploy/browser/**/*.ts"),
    ],
  },
  {
    name: "web",
    include: [resolve(root, "web/**/*.ts"), resolve(root, "web/**/*.tsx")],
  },
  {
    name: "tests-unit",
    include: [
      resolve(root, "tests/*.ts"),
      resolve(root, "tests/fixtures/**/*.ts"),
      resolve(root, "tests/unit/**/*.ts"),
    ],
  },
  {
    name: "tests-integration",
    include: [resolve(root, "tests/integration/**/*.ts")],
  },
  {
    name: "tests-browser",
    include: [resolve(root, "tests/browser/**/*.ts")],
  },
];

const knownTestDirs = new Set(["fixtures", "unit", "integration", "browser"]);
const extraTestDirs = readdirSync(resolve(root, "tests"), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory() && !knownTestDirs.has(entry.name))
  .map((entry) => resolve(root, "tests", entry.name, "**/*.ts"));
if (extraTestDirs.length > 0) {
  slices.push({ name: "tests-extra", include: extraTestDirs });
}

const cacheDir = resolve(root, "node_modules/.cache/telo-typecheck");
mkdirSync(cacheDir, { recursive: true });

const defaultConcurrency = process.env.CI
  ? 1
  : Math.min(
      slices.length,
      Math.max(2, Math.floor(availableParallelism() / 2)),
    );
const parsedConcurrency = Number(process.env.TYPECHECK_CONCURRENCY);
const concurrency =
  Number.isInteger(parsedConcurrency) && parsedConcurrency >= 1
    ? Math.min(slices.length, parsedConcurrency)
    : defaultConcurrency;

function writeIfChanged(path: string, content: string) {
  try {
    if (readFileSync(path, "utf8") === content) return;
  } catch {
    // File does not exist yet.
  }
  writeFileSync(path, content);
}

function runSlice(slice: { name: string; include: string[] }): Promise<{
  name: string;
  code: number;
  stdout: string;
  stderr: string;
}> {
  const configPath = join(cacheDir, `tsconfig.${slice.name}.json`);
  const buildInfoPath = join(cacheDir, `${slice.name}.tsbuildinfo`);
  const config = JSON.stringify(
    {
      extends: resolve(root, "tsconfig.json"),
      compilerOptions: {
        incremental: true,
        tsBuildInfoFile: buildInfoPath,
        typeRoots: [resolve(root, "node_modules/@types")],
        paths: {
          "@telo/plugin-sdk": [resolve(root, "sdk/plugin/index.ts")],
        },
      },
      include: slice.include,
    },
    null,
    2,
  );
  writeIfChanged(configPath, config);

  return new Promise((resolvePromise) => {
    const child = spawn("node", [tsc, "--noEmit", "-p", configPath], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("close", (code) => {
      resolvePromise({
        name: slice.name,
        code: code ?? 1,
        stdout,
        stderr,
      });
    });
  });
}

let failed = false;
let nextIndex = 0;

async function worker() {
  for (;;) {
    const index = nextIndex++;
    if (index >= slices.length) return;
    const slice = slices[index];
    if (!slice) return;
    const result = await runSlice(slice);
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.code !== 0) {
      failed = true;
      if (concurrency === 1) return;
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
if (failed) process.exit(1);
