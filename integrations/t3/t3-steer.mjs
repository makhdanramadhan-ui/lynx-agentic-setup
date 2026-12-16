import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const APP_DIR = process.env.T3CODE_APP_DIR ?? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Programs", "t3code");
const APP_EXE = join(APP_DIR, "T3 Code (Beta).exe");
const ASAR = join(APP_DIR, "resources/server.asar");
const CACHE_ROOT = process.env.T3_CLI_CACHE ?? join(homedir(), ".cache", "t3-cli");
const QUEUE_MODE = 'mode: "queue",';
const SEND_MARKER = 'fn("cli.thread.send")';

function patchedBin() {
  const dir = join(CACHE_ROOT, String(Math.trunc(statSync(ASAR).mtimeMs)));
  const dist = join(dir, "apps/server/dist");
  const bin = join(dist, "bin.mjs");
  if (existsSync(join(dir, ".patched"))) return bin;
  execFileSync("npx", ["--yes", "@electron/asar", "extract", ASAR, dir], { stdio: "ignore", shell: true });
  const cli = readdirSync(dist).find((name) => /^binCli-.*\.mjs$/.test(name));
  if (!cli) throw new Error(`binCli bundle not found in ${dist}`);
  const path = join(dist, cli);
  const source = readFileSync(path, "utf8");
  const sendAt = source.indexOf(SEND_MARKER);
  const modeAt = source.indexOf(QUEUE_MODE, sendAt);
  if (sendAt < 0 || modeAt < 0) throw new Error(`thread send mode not found in ${path}; T3 CLI changed`);
  writeFileSync(path, source.slice(0, modeAt) + 'mode: process.env.T3_SEND_MODE ?? "queue",' + source.slice(modeAt + QUEUE_MODE.length));
  writeFileSync(join(dir, ".patched"), cli);
  return bin;
}

const [threadId, ...rest] = process.argv.slice(2);
if (!threadId) {
  console.error("usage: node t3-steer.mjs <thread-id> [--wait] < message.txt");
  process.exit(64);
}
const message = readFileSync(0, "utf8");
const result = spawnSync(APP_EXE, [patchedBin(), "thread", "send", "--json", ...rest, threadId, "-"], {
  input: message,
  stdio: ["pipe", "inherit", "inherit"],
  env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", T3CODE_HOME: process.env.T3CODE_HOME ?? join(homedir(), ".t3"), T3_SEND_MODE: "steer" },
});
process.exit(result.status ?? 1);
