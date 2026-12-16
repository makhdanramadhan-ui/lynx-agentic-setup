#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const LYNX_HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = JSON.parse(readFileSync(path.join(LYNX_HOME, "lynx.config.json"), "utf8"));
const INSTALLED_FILE = path.join(LYNX_HOME, "installed.json");
const INSTALLED = existsSync(INSTALLED_FILE) ? JSON.parse(readFileSync(INSTALLED_FILE, "utf8")).harnesses : [];
const UNAVAILABLE = /quota|exhausted|rate.?limit|\b429\b|usage limit|limit reached|insufficient credits|not logged in|sign in again|log in again|unauthori[sz]ed|authenticat|ALL_ACCOUNTS_UNAVAILABLE/i;
const USAGE = "usage: dispatch.mjs <role> <project-dir> <task-file> [--runtime <name>] [--model <id>]";

function fail(message) {
  console.error(message);
  process.exit(64);
}

const RUNTIMES = {
  claude: { cli: "claude", args: ({ role, prompt, model, taskFile }) => ["-p", "--add-dir", LYNX_HOME, path.dirname(taskFile), "--agent", role, "--permission-mode", "acceptEdits", ...(model ? ["--model", model] : []), prompt] },
  codex: { cli: "codex", args: ({ dir, prompt, model, readonly }) => ["exec", "-C", dir, "-s", readonly ? "read-only" : "workspace-write", "--skip-git-repo-check", ...(model ? ["-m", model] : []), prompt] },
  antigravity: { cli: "agy", args: ({ role, prompt, model, taskFile }) => ["--agent", role, "--mode", "accept-edits", "--add-dir", LYNX_HOME, "--add-dir", path.dirname(taskFile), ...(model ? ["--model", model] : []), "-p", prompt] },
  opencode: { cli: "opencode", args: ({ role, prompt, model }) => ["run", "--agent", role, ...(model ? ["--model", model] : []), prompt] },
  gemini: { cli: "gemini", args: ({ prompt, model }) => ["--yolo", ...(model ? ["-m", model] : []), "-p", prompt] },
  qwen: { cli: "qwen", args: ({ prompt, model }) => ["--yolo", ...(model ? ["-m", model] : []), "-p", prompt] },
  omp: { cli: "omp", args: ({ dir, roleFile, prompt, model }) => ["-p", "--cwd", dir, "--append-system-prompt", roleFile, ...(model ? ["--model", model] : []), prompt] },
  pi: { cli: "pi", args: ({ prompt, model, readonly }) => ["-p", "--no-session", ...(readonly ? ["--tools", "read,grep,find,ls"] : []), ...(model ? ["--model", model] : []), prompt] },
  hermes: { cli: "hermes", args: ({ prompt, model }) => ["chat", "--oneshot", "--quiet", "--yolo", ...(model ? ["--model", model] : []), "-q", prompt] },
  openclaw: { cli: "openclaw", args: ({ dir, prompt, model }) => ["agent", "exec", "--cwd", dir, ...(model ? ["--model", model] : []), prompt] },
  copilot: { cli: "copilot", args: ({ role, prompt, model, taskFile }) => ["-p", prompt, "-s", "--agent", role, "--allow-all-tools", "--no-ask-user", "--add-dir", LYNX_HOME, "--add-dir", path.dirname(taskFile), ...(model ? ["--model", model] : [])] },
  amp: { cli: "amp", args: ({ prompt }) => ["-x", prompt] },
  kiro: { cli: "kiro-cli", args: ({ role, prompt, model }) => ["chat", "--no-interactive", "--trust-all-tools", "--agent", role, ...(model ? ["--model", model] : []), prompt] },
  droid: { cli: "droid", args: ({ dir, prompt, model, readonly }) => ["exec", "--cwd", dir, ...(readonly ? [] : ["--auto", "medium"]), ...(model ? ["-m", model] : []), prompt] },
  goose: { cli: "goose", args: ({ prompt, model }) => ["run", "--no-session", "--quiet", ...(model ? ["--model", model] : []), "-t", prompt] },
  t3: { cli: "t3", command: ({ role, dir, taskFile }) => [process.execPath, [path.join(LYNX_HOME, "integrations", "t3", "t3-dispatch.mjs"), role, dir, taskFile]] },
};

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { runtime: { type: "string" }, model: { type: "string" } },
});
const [role, projectDir, taskSource] = positionals;
if (!role || !projectDir || !taskSource) fail(USAGE);

const roleFile = path.join(LYNX_HOME, "roles", `${role}.md`);
if (!existsSync(roleFile)) fail(`unknown role ${role}; roles live in ${path.dirname(roleFile)}`);

const dir = path.resolve(projectDir);
const taskFile = path.resolve(taskSource);
const readonly = /^readonly:\s*true\s*$/m.test(readFileSync(roleFile, "utf8"));
const subagentRules = path.join(LYNX_HOME, "core", "subagent-rules.md");
const prompt = [
  `You are the ${role} subagent.`,
  `Read and follow ${slash(roleFile)} and ${slash(subagentRules)}.`,
  `Then read the task in ${slash(taskFile)} and carry it out in ${slash(dir)}.`,
  "Finish with the report those files require.",
].join(" ");

function slash(p) {
  return p.replaceAll("\\", "/");
}

function commandLine(command, args) {
  if (process.platform !== "win32" || command === process.execPath) return { command, args, shell: false };
  const quoted = [command, ...args].map((arg) => (/[\s"&|<>^()]/.test(arg) ? `"${arg.replaceAll('"', "'")}"` : arg));
  return { command: quoted.join(" "), args: [], shell: true };
}

function killTree(child) {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill();
}

function available(cli) {
  const probe = process.platform === "win32" ? spawnSync("where.exe", [cli], { stdio: "ignore" }) : spawnSync("which", [cli], { stdio: "ignore" });
  return probe.status === 0;
}

function modelFor(runtime) {
  if (options.model) return options.model;
  const models = CONFIG.models[runtime] ?? {};
  return models[role] ?? models["*"];
}

const usable = (name) => (name === "t3" || INSTALLED.includes(name)) && available(RUNTIMES[name].cli);

function runtimeChain() {
  if (options.runtime) {
    if (!RUNTIMES[options.runtime]) fail(`unknown runtime ${options.runtime}; choose from ${Object.keys(RUNTIMES).join(", ")}`);
    if (!usable(options.runtime)) fail(`runtime ${options.runtime} is not set up; run: node ${slash(path.join(LYNX_HOME, "install.mjs"))} --harness ${options.runtime}`);
    return [options.runtime];
  }
  return (CONFIG.roles[role]?.runtimes ?? CONFIG.dispatch.runtimes).filter((name) => RUNTIMES[name] && usable(name));
}

function runOnce(runtime) {
  const spec = RUNTIMES[runtime];
  const context = { role, dir, taskFile, roleFile, prompt, readonly, model: modelFor(runtime) };
  const [command, args] = spec.command ? spec.command(context) : [spec.cli, spec.args(context)];
  const line = commandLine(command, args);
  process.stderr.write(`RUNTIME ${runtime} role=${role} dir=${slash(dir)}\n`);
  return new Promise((resolve) => {
    const child = spawn(line.command, line.args, { cwd: dir, shell: line.shell, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, LYNX_AGENTIC_HOME: LYNX_HOME } });
    let output = "";
    const timer = setTimeout(() => killTree(child), CONFIG.dispatch.timeoutMinutes * 60_000);
    for (const [stream, sink] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      stream.on("data", (chunk) => {
        output += chunk;
        sink.write(chunk);
      });
    }
    child.on("error", (error) => {
      output += String(error);
      process.stderr.write(`${error}\n`);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ status: code ?? 1, output });
    });
  });
}

const chain = runtimeChain();
if (!chain.length) {
  console.error(`no dispatch runtime is set up; installed harnesses: ${INSTALLED.join(", ") || "none"}. Run install.mjs --harness <name> first`);
  process.exit(69);
}

let result = { status: 1, output: "" };
for (const [index, runtime] of chain.entries()) {
  result = await runOnce(runtime);
  if (result.status === 0 || !UNAVAILABLE.test(result.output)) break;
  if (index < chain.length - 1) process.stderr.write(`FALLBACK ${runtime} unavailable, trying ${chain[index + 1]}\n`);
}
process.exit(result.status);
