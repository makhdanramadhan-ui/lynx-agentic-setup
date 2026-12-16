#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { HARNESSES } from "./lib/harnesses.mjs";
import { loadRoles } from "./lib/roles.mjs";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const ECC_REPO = "https://github.com/affaan-m/ECC.git";
const BLOCK_BEGIN = "<!-- lynx-agentic:begin -->";
const BLOCK_END = "<!-- lynx-agentic:end -->";
const COPY_EXCLUDE = new Set([".git", "node_modules", "backups", "state", "skills-index.tsv"]);

const { values: options } = parseArgs({
  options: {
    harness: { type: "string" },
    home: { type: "string", default: homedir() },
    "ecc-root": { type: "string" },
    "ecc-profile": { type: "string" },
    "skip-skills": { type: "boolean", default: false },
    "skip-ecc": { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
  },
});

const home = path.resolve(options.home);
const lynxHome = path.join(home, ".lynx-agentic");
const eccRoot = path.resolve(options["ecc-root"] ?? process.env.ECC_ROOT ?? path.join(home, "ECC"));
const backupDir = path.join(lynxHome, "backups", new Date().toISOString().replace(/[:.]/g, "-"));
const dryRun = options["dry-run"];
const HOME_OVERRIDES = [
  ["CLAUDE_CONFIG_DIR", ".claude"],
  ["CODEX_HOME", ".codex"],
  ["HERMES_HOME", ".hermes"],
  ["OPENCLAW_STATE_DIR", ".openclaw"],
  ["PI_CODING_AGENT_DIR", ".pi/agent"],
];
const customHome = home !== path.resolve(homedir());
const childEnv = {
  ...process.env,
  ...(customHome && { HOME: home, USERPROFILE: home, ...Object.fromEntries(HOME_OVERRIDES.map(([env, dir]) => [env, path.join(home, dir)])) }),
  ECC_ROOT: eccRoot,
  LYNX_AGENTIC_HOME: lynxHome,
};

function homePath(relative) {
  const override = HOME_OVERRIDES.find(([env, dir]) => childEnv[env] && (relative === dir || relative.startsWith(`${dir}/`)));
  return override ? path.join(childEnv[override[0]], relative.slice(override[1].length)) : path.join(home, relative);
}
const config = JSON.parse(readFileSync(path.join(REPO, "lynx.config.json"), "utf8"));
const slash = (p) => p.replaceAll("\\", "/");
const log = (message) => console.log(`${dryRun ? "[dry-run] " : ""}${message}`);

function fail(message) {
  console.error(message);
  process.exit(64);
}

function spawnCommand(command, args, options = {}) {
  const base = { env: childEnv, encoding: "utf8", ...options };
  if (process.platform !== "win32") return spawnSync(command, args, base);
  const quoted = [command, ...args].map((arg) => (/[\s"&|<>^()]/.test(arg) ? `"${arg.replaceAll('"', '\\"')}"` : arg));
  return spawnSync(quoted.join(" "), { ...base, shell: true });
}

const available = (command) => spawnCommand(command, ["--version"], { stdio: "ignore", timeout: 30_000 }).status === 0;

function run(command, args, cwd) {
  log(`run ${command} ${args.join(" ")}`);
  if (dryRun) return 0;
  return spawnCommand(command, args, { cwd, stdio: "inherit" }).status ?? 1;
}

function backup(target) {
  if (!existsSync(target)) return;
  const relative = path.relative(home, target);
  const outside = relative.startsWith("..") || path.isAbsolute(relative);
  const copy = path.join(backupDir, outside ? path.join("external", target.replace(/^([A-Za-z]):/, "$1")) : relative);
  if (dryRun) return;
  mkdirSync(path.dirname(copy), { recursive: true });
  cpSync(target, copy);
}

function writeManaged(target, content) {
  if (existsSync(target) && readFileSync(target, "utf8") === content) return;
  log(`write ${target}`);
  if (dryRun) return;
  backup(target);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function writeBlock(target, block) {
  const managed = `${BLOCK_BEGIN}\n${block.trim()}\n${BLOCK_END}`;
  const current = existsSync(target) ? readFileSync(target, "utf8") : "";
  const start = current.indexOf(BLOCK_BEGIN);
  const end = current.indexOf(BLOCK_END);
  const next = start >= 0 && end > start
    ? `${current.slice(0, start)}${managed}${current.slice(end + BLOCK_END.length)}`
    : `${current.trimEnd()}${current.trim() ? "\n\n" : ""}${managed}\n`;
  writeManaged(target, next);
}

function updateJson(target, update) {
  let data = {};
  if (existsSync(target)) {
    try {
      data = JSON.parse(readFileSync(target, "utf8"));
    } catch {
      log(`skip ${target}: not plain JSON, add the entries by hand (see lynx.config.json)`);
      return;
    }
  }
  update(data);
  writeManaged(target, `${JSON.stringify(data, null, 2)}\n`);
}

function updateYamlMap(target, key, entries) {
  const lines = existsSync(target) ? readFileSync(target, "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n") : [];
  const keyPattern = new RegExp(`^${key}:\\s*(\\{\\s*\\})?\\s*(#.*)?$`);
  let start = lines.findIndex((line) => keyPattern.test(line));
  if (start < 0) {
    if (lines.some((line) => line.startsWith(`${key}:`))) {
      log(`skip ${target}: \`${key}\` is not a block mapping, add the entries by hand (see lynx.config.json)`);
      return;
    }
    if (lines.length) lines.push("");
    lines.push(`${key}:`);
    start = lines.length - 1;
  } else {
    lines[start] = `${key}:`;
  }
  const blockEnd = () => {
    let end = lines.findIndex((line, index) => index > start && /^\S/.test(line));
    if (end < 0) end = lines.length;
    while (end > start + 1 && !lines[end - 1].trim()) end -= 1;
    return end;
  };
  const indent = lines.slice(start + 1, blockEnd()).find((line) => line.trim() && !line.trim().startsWith("#"))?.match(/^\s+/)[0] ?? "  ";
  for (const [name, value] of entries) {
    const entry = `${indent}${name}: ${JSON.stringify(value)}`;
    const existing = lines.findIndex((line, index) => index > start && index < blockEnd() && line.startsWith(`${indent}${name}:`));
    if (existing < 0) lines.splice(blockEnd(), 0, entry);
    else if (lines[existing].slice(indent.length + name.length + 1).trim().startsWith("{")) lines[existing] = entry;
    else log(`${target}: \`${name}\` already defined, left unchanged`);
  }
  writeManaged(target, `${lines.join("\n")}\n`);
}

function fill(value, vars) {
  if (typeof value === "string") return value.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key]);
  if (Array.isArray(value)) return value.map((item) => fill(item, vars));
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item, vars)]));
}

function mcpServers(harness) {
  return Object.entries(config.mcpServers).map(([name, server]) => {
    const filled = fill(server, { ECC_ROOT: slash(eccRoot), HARNESS: harness });
    const wrapped = process.platform === "win32" && filled.command === "npx" ? { ...filled, command: "cmd", args: ["/c", "npx", ...filled.args] } : filled;
    return [name, wrapped];
  });
}

function copyRepoToLynxHome() {
  if (path.resolve(REPO) === path.resolve(lynxHome)) return;
  log(`copy ${REPO} -> ${lynxHome}`);
  if (dryRun) return;
  cpSync(REPO, lynxHome, { recursive: true, force: true, filter: (source) => !COPY_EXCLUDE.has(path.basename(source)) });
}

const HARNESS_NAMES = Object.keys(HARNESSES);
const INSTALLED_FILE = path.join(lynxHome, "installed.json");

function parseHarnesses(answer) {
  const requested = answer
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((item) => (/^\d+$/.test(item) ? HARNESS_NAMES[Number(item) - 1] : item.toLowerCase()));
  const unknown = requested.filter((name) => !HARNESSES[name]);
  if (unknown.length) fail(`unknown harness: ${unknown.join(", ")}; choose from ${HARNESS_NAMES.join(", ")}`);
  return [...new Set(requested)];
}

async function askHarnesses() {
  const found = (name) => existsSync(homePath(HARNESSES[name].home)) || available(HARNESSES[name].cli);
  console.log("Which harnesses should get the setup?");
  HARNESS_NAMES.forEach((name, index) => console.log(`  ${index + 1}. ${HARNESSES[name].label} (${name})${found(name) ? "  [found on this machine]" : ""}`));
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question("Numbers or names, comma-separated: ");
  prompt.close();
  return parseHarnesses(answer);
}

async function selectHarnesses() {
  if (options.harness) return parseHarnesses(options.harness);
  if (process.stdin.isTTY) return askHarnesses();
  fail(`choose harnesses with --harness <list>, for example --harness omp,claude (available: ${HARNESS_NAMES.join(", ")})`);
}

function recordInstalled(selected) {
  const previous = existsSync(INSTALLED_FILE) ? JSON.parse(readFileSync(INSTALLED_FILE, "utf8")).harnesses : [];
  writeManaged(INSTALLED_FILE, `${JSON.stringify({ harnesses: [...new Set([...previous, ...selected])] }, null, 2)}\n`);
}

function rulesFor(harness) {
  const rules = readFileSync(path.join(REPO, "core", "AGENTS.md"), "utf8").trim();
  if (harness.rulesWithoutOrchestrator) return rules;
  return `${rules}\n\n${readFileSync(path.join(REPO, "core", "orchestrator.md"), "utf8").trim()}`;
}

function installAgents(name, harness, roles) {
  if (!harness.agentsDir) return;
  const models = config.models[name] ?? {};
  for (const role of roles) {
    const settings = { model: models[role.name] ?? models["*"], effort: config.roles[role.name]?.effort };
    writeManaged(path.join(homePath(harness.agentsDir), harness.agentFile(role)), harness.renderAgent(role, settings));
  }
}

function installMcp(name, harness) {
  const servers = mcpServers(name);
  if (harness.mcp.kind === "json") {
    updateJson(homePath(harness.mcp.file), (data) => {
      data[harness.mcp.key] ??= {};
      for (const [server, spec] of servers) data[harness.mcp.key][server] = harness.mcp.shape(spec);
    });
    return;
  }
  if (harness.mcp.kind === "yaml") {
    updateYamlMap(homePath(harness.mcp.file), harness.mcp.key, servers.map(([server, spec]) => [server, harness.mcp.shape(spec, server)]));
    return;
  }
  if (!available(harness.cli)) return log(`${harness.label}: \`${harness.cli}\` not found, MCP servers not registered`);
  for (const [server, spec] of servers) {
    const status = run(harness.cli, harness.mcp.args(server, spec));
    if (status !== 0) log(`${harness.label}: ${server} not added (it may already exist)`);
  }
}

function installAntigravityExtras() {
  const hooks = JSON.parse(fill(readFileSync(path.join(REPO, "integrations", "memory-hooks", "antigravity-hooks.json"), "utf8"), { HOOKS_DIR: slash(path.join(lynxHome, "integrations", "memory-hooks")) }));
  updateJson(path.join(home, ".gemini", "config", "hooks.json"), (data) => Object.assign(data, hooks));
  const evolved = slash(path.join(home, ".local", "share", "ecc-homunculus", "evolved", "skills"));
  updateJson(path.join(home, ".gemini", "config", "skills.json"), (data) => {
    data.entries ??= [];
    if (!data.entries.some((entry) => entry.path === evolved)) data.entries.push({ path: evolved });
  });
}

function installOmpExtras() {
  const ompAgent = path.join(home, ".omp", "agent");
  const copies = [
    [path.join(REPO, "integrations", "omp", "extensions"), path.join(ompAgent, "extensions")],
    [path.join(REPO, "integrations", "omp", "themes"), path.join(ompAgent, "themes")],
    [path.join(REPO, "integrations", "memory-hooks"), path.join(ompAgent, "ecc")],
  ];
  for (const [from, to] of copies) {
    log(`copy ${from} -> ${to}`);
    if (dryRun) continue;
    cpSync(from, to, { recursive: true, force: true });
  }
  const configTarget = path.join(ompAgent, "config.yml");
  if (existsSync(configTarget)) return log(`keep existing ${configTarget} (compare with integrations/omp/config.example.yml)`);
  writeManaged(configTarget, fill(readFileSync(path.join(REPO, "integrations", "omp", "config.example.yml"), "utf8"), { HOME: slash(home) }));
}

const EXTRAS = { antigravity: installAntigravityExtras, omp: installOmpExtras };

function installEcc(selected) {
  const patch = path.join(REPO, "integrations", "memory-hooks", "ecc-memory-harness.patch");
  if (!existsSync(eccRoot) && run("git", ["clone", "--depth", "1", ECC_REPO, eccRoot]) !== 0) fail(`git clone ${ECC_REPO} failed`);
  if (existsSync(eccRoot)) {
    const applied = spawnSync("git", ["apply", "--reverse", "--check", patch], { cwd: eccRoot, stdio: "ignore" }).status === 0;
    const applies = !applied && spawnSync("git", ["apply", "--check", patch], { cwd: eccRoot, stdio: "ignore" }).status === 0;
    if (applies) run("git", ["apply", patch], eccRoot);
    else log(applied ? "ECC memory patch already applied" : "ECC memory patch does not apply to this ECC revision; skipped");
  }
  if (selected.includes("omp") && available("omp")) run("omp", ["plugin", "install", "ecc-universal"]);
  const profile = options["ecc-profile"];
  if (!profile) return;
  for (const name of selected) {
    const target = HARNESSES[name].eccTarget;
    if (target) run(process.execPath, [path.join(eccRoot, "scripts", "install-apply.js"), "--target", target, "--profile", profile, "--enable-hooks"], eccRoot);
  }
}

function installSkills(selected) {
  const agents = selected.map((name) => HARNESSES[name].skillsAgent).filter(Boolean);
  const args = [path.join(REPO, "skills", "install-skills.mjs"), "--home", home, ...agents.flatMap((agent) => ["--agent", agent]), ...(dryRun ? ["--dry-run"] : [])];
  const status = spawnSync(process.execPath, args, { stdio: "inherit", env: childEnv }).status ?? 1;
  if (status !== 0) process.exitCode = status;
}

const selected = await selectHarnesses();
if (!selected.length) fail("no harness chosen; nothing to install");
log(`harnesses: ${selected.join(", ")}`);

copyRepoToLynxHome();
const roles = loadRoles(REPO);
const writtenRules = new Set();
for (const name of selected) {
  const harness = HARNESSES[name];
  if (harness.rules && !writtenRules.has(harness.rules)) {
    writeBlock(homePath(harness.rules), rulesFor(harness));
    writtenRules.add(harness.rules);
  }
  installAgents(name, harness, roles);
  installMcp(name, harness);
  EXTRAS[name]?.();
}
recordInstalled(selected);
if (!options["skip-ecc"]) installEcc(selected);
if (!options["skip-skills"]) installSkills(selected);
if (!dryRun) spawnSync(process.execPath, [path.join(lynxHome, "bin", "skills-index.mjs")], { stdio: "inherit", env: childEnv });
log(existsSync(backupDir) ? `replaced files were backed up to ${backupDir}` : "no existing files were replaced");
