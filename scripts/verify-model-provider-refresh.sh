#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
phase="${1:-all}"
case "$phase" in all|core|browser|browser-current) ;; *) exit 2 ;; esac
bun install --frozen-lockfile
bun install --cwd services/code-truth --frozen-lockfile
bun install --cwd templates/plugin --frozen-lockfile
uv python install 3.12.11
export PATH="$(dirname "$(uv python find 3.12.11)"):$PATH"
export TMPDIR="${TELO_VERIFY_TOOLS_DIR:-/env/telo-verification}/tmp"
mkdir -p "$TMPDIR"
bun scripts/plugin-distribution.ts
bun run plugin:build examples/plugins/word-count
bun run plugin:build examples/plugins/repository-insights
bun run plugin:verify

database_dir=""
cleanup() {
  if [[ -n "$database_dir" ]]; then
    "$postgres_bin/pg_ctl" -D "$database_dir" -m immediate -w stop
    rm -rf "$database_dir"
  fi
}
trap cleanup EXIT

if [[ -z "${TEST_DATABASE_URL:-}" ]]; then
  tools_dir="${TELO_VERIFY_TOOLS_DIR:-/env/telo-verification}"
  mkdir -p "$tools_dir" node_modules/.cache
  bun add --cwd "$tools_dir" @embedded-postgres/linux-x64@18.1.0-beta.16
  postgres_package="$tools_dir/node_modules/@embedded-postgres/linux-x64"
  (cd "$postgres_package" && node scripts/hydrate-symlinks.js)
  postgres_bin="$postgres_package/native/bin"
  chmod u+x "$postgres_bin/"*
  export LD_LIBRARY_PATH="$postgres_package/native/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  database_dir="$(mktemp -d "$PWD/node_modules/.cache/model-refresh-db.XXXXXX")"
  port="$(node --input-type=module -e 'import net from "node:net"; const server = net.createServer(); server.listen(0, "127.0.0.1", () => { console.log(server.address().port); server.close(); });')"
  "$postgres_bin/initdb" -D "$database_dir" -U postgres -A trust --locale=C -E UTF8
  "$postgres_bin/pg_ctl" -D "$database_dir" -l "$database_dir/server.log" -o "-h 127.0.0.1 -k $database_dir -p $port" -w start
  export TEST_DATABASE_URL="postgres://postgres@127.0.0.1:$port/postgres"
fi

export CI=true
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=1280}"
export TYPECHECK_CONCURRENCY=1
export NO_PROXY="localhost,127.0.0.1${NO_PROXY:+,$NO_PROXY}"
if [[ "$phase" == all || "$phase" == core ]]; then
  bun run check
  bun run typecheck
  bun test --timeout 60000
fi
bun run build
bun run test:runtime
if [[ "$phase" == core ]]; then
  exit 0
fi
bun x playwright install --only-shell chromium
browser_deps="${TELO_VERIFY_BROWSER_DEPS_DIR:-/env/telo-browser-deps}"
mkdir -p "$browser_deps/lists/partial" "$browser_deps/archives/partial" "$browser_deps/root"
apt_options=(-o "Dir::State::lists=$browser_deps/lists" -o "Dir::State::status=/dev/null" -o "Dir::Cache::archives=$browser_deps/archives" -o Debug::NoLocking=true)
apt-get "${apt_options[@]}" update
apt-get "${apt_options[@]}" --download-only --no-install-recommends -y install \
  libasound2 libatk-bridge2.0-0 libatk1.0-0 libatspi2.0-0 libcairo2 libcups2 \
  libdbus-1-3 libdrm2 libgbm1 libglib2.0-0 libnspr4 libnss3 libpango-1.0-0 \
  libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 \
  libxrandr2 fonts-liberation fonts-noto-color-emoji
for package in "$browser_deps/archives/"*.deb; do
  case "$(basename "$package")" in libc6_*|libc-bin_*) continue ;; esac
  LD_LIBRARY_PATH= dpkg-deb -x "$package" "$browser_deps/root"
done
export LD_LIBRARY_PATH="$browser_deps/root/usr/lib/x86_64-linux-gnu:$browser_deps/root/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
printf '<fontconfig><dir>%s/root/usr/share/fonts</dir><cachedir>%s/font-cache</cachedir></fontconfig>\n' "$browser_deps" "$browser_deps" > "$browser_deps/fonts.conf"
export FONTCONFIG_FILE="$browser_deps/fonts.conf"
browser_status=0
if [[ "$phase" != browser-current ]]; then
  baseline_dir="$(mktemp -d "$TMPDIR/model-refresh-baseline.XXXXXX")"
  baseline_commit="2782d4d2239d08e625bd60ccbd9b2ca4b5f627f5"
  git rev-parse "$baseline_commit"
  git archive "$baseline_commit" | tar -x -C "$baseline_dir"
  ln -s "$PWD/node_modules" "$baseline_dir/node_modules"
  (
    cd "$baseline_dir"
    bun run build
    bun run test:browser tests/browser/model-providers.e2e.ts tests/browser/loading.e2e.ts tests/browser/transcription.e2e.ts tests/browser/setup-navigation.e2e.ts
  ) || browser_status=$?
fi
bun run test:browser tests/browser/model-providers.e2e.ts tests/browser/loading.e2e.ts tests/browser/transcription.e2e.ts tests/browser/setup-navigation.e2e.ts || browser_status=$?
exit "$browser_status"
