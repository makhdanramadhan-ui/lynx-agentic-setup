#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const ECC_REPO = "https://github.com/affaan-m/ECC.git";
const ECC_PATCH = path.join(REPO, "ecc", "ecc-memory-harness.patch");

const { values: options } = parseArgs({
  options: {
    home: { type: "string", default: homedir() },
    "ecc-root": { type: "string" },
    "skip-skills": { type: "boolean", default: false },
    "skip-ecc": { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
  },
});

const home = path.resolve(options.home);
const ompAgent = path.join(home, ".omp", "agent");
const geminiConfig = path.join(home, ".gemini", "config");
const eccRoot = path.resolve(options["ecc-root"] ?? process.env.ECC_ROOT ?? path.join(home, "ECC"));
const backupDir = path.join(ompAgent, "backups", `lynx-agentic-${new Date().toISOString().replace(/[:.]/g, "-")}`);
const dryRun = options["dry-run"];
const slash = (p) => p.replaceAll("\\", "/");

const MANAGED = [
  ["rules/RULES.md", "RULES.md"],
  ["rules/orchestrator.md", "orchestrator.md"],
  ["rules/subagent-rules.md", "subagent-rules.md"],
  ["agents", "agents"],
  ["extensions", "extensions"],
  ["scripts", "scripts"],
  ["themes", "themes"],
  ["qwen", "qwen"],
];

const TEMPLATES = [
  ["omp/config.example.yml", path.join(ompAgent, "config.yml")],
  ["omp/mcp.json", path.join(ompAgent, "mcp.json")],
  ["antigravity/hooks.json", path.join(geminiConfig, "hooks.json")],
  ["antigravity/mcp_config.json", path.join(geminiConfig, "mcp_config.json")],
];

const log = (message) => console.log(`${dryRun ? "[dry-run] " : ""}${message}`);

const SHIMMED = new Set(["omp", "npx"]);
const quoteArg = (arg) => (/[\s"]/.test(arg) ? `"${arg.replaceAll('"', '\\"')}"` : arg);

function spawnCommand(command, args, options) {
  if (process.platform !== "win32" || !SHIMMED.has(command)) return spawnSync(command, args, options);
  return spawnSync([command, ...args].map(quoteArg).join(" "), { ...options, shell: true });
}

function run(command, args, cwd) {
  log(`run ${command} ${args.join(" ")}`);
  if (dryRun) return 0;
  return spawnCommand(command, args, { cwd, stdio: "inherit" }).status ?? 1;
}

const available = (command) => spawnCommand(command, ["--version"], { stdio: "ignore" }).status === 0;

function listFiles(source) {
  if (!statSync(source).isDirectory()) return [""];
  return readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(source, path.join(entry.parentPath, entry.name)));
}

function backupIfChanged(source, target) {
  if (!existsSync(target) || readFileSync(source).equals(readFileSync(target))) return;
  const backup = path.join(backupDir, path.relative(ompAgent, target));
  log(`backup ${target} -> ${backup}`);
  if (dryRun) return;
  mkdirSync(path.dirname(backup), { recursive: true });
  cpSync(target, backup);
}

function installManaged() {
  for (const [from, to] of MANAGED) {
    const source = path.join(REPO, from);
    for (const relative of listFiles(source)) {
      const file = path.join(source, relative);
      const target = path.join(ompAgent, to, relative);
      backupIfChanged(file, target);
      log(`copy ${slash(path.join(from, relative))} -> ${target}`);
      if (dryRun) continue;
      mkdirSync(path.dirname(target), { recursive: true });
      cpSync(file, target);
    }
  }
  const eccTarget = path.join(ompAgent, "ecc");
  for (const name of readdirSync(path.join(REPO, "ecc")).filter((file) => file.endsWith(".mjs"))) {
    const file = path.join(REPO, "ecc", name);
    backupIfChanged(file, path.join(eccTarget, name));
    log(`copy ecc/${name} -> ${path.join(eccTarget, name)}`);
    if (dryRun) continue;
    mkdirSync(eccTarget, { recursive: true });
    cpSync(file, path.join(eccTarget, name));
  }
}

function installTemplates() {
  const values = { HOME: slash(home), OMP_AGENT: slash(ompAgent), ECC_ROOT: slash(eccRoot) };
  for (const [from, target] of TEMPLATES) {
    if (existsSync(target)) {
      log(`keep existing ${target} (compare with ${from})`);
      continue;
    }
    const content = readFileSync(path.join(REPO, from), "utf8").replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
    log(`write ${target}`);
    if (dryRun) continue;
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content, "utf8");
  }
}

function installEcc() {
  if (!existsSync(eccRoot) && run("git", ["clone", "--depth", "1", ECC_REPO, eccRoot]) !== 0) {
    throw new Error(`git clone ${ECC_REPO} failed`);
  }
  if (dryRun && !existsSync(eccRoot)) return log(`apply ${ECC_PATCH} in ${eccRoot}`);
  const applied = spawnSync("git", ["apply", "--reverse", "--check", ECC_PATCH], { cwd: eccRoot, stdio: "ignore" }).status === 0;
  if (applied) return log("ECC memory patch already applied");
  if (spawnSync("git", ["apply", "--check", ECC_PATCH], { cwd: eccRoot, stdio: "ignore" }).status !== 0) {
    return log("ECC memory patch does not apply to this ECC revision; skipped (upstream may already include it)");
  }
  run("git", ["apply", ECC_PATCH], eccRoot);
}

function installEccPlugin() {
  if (available("omp")) run("omp", ["plugin", "install", "ecc-universal"]);
  else log("omp not found: install Oh My Pi, then run `omp plugin install ecc-universal`");
}

installManaged();
installTemplates();
if (!options["skip-ecc"]) {
  installEcc();
  installEccPlugin();
}
if (!options["skip-skills"]) {
  const args = [path.join(REPO, "skills", "install-skills.mjs"), "--home", home, ...(dryRun ? ["--dry-run"] : [])];
  const status = spawnSync(process.execPath, args, { stdio: "inherit" }).status ?? 1;
  if (status !== 0) process.exitCode = status;
}
if (home === homedir() && available("omp")) run(process.execPath, [path.join(ompAgent, "scripts", "skills-index.mjs")]);
log(existsSync(backupDir) ? `replaced files were backed up to ${backupDir}` : "no existing files were replaced");
