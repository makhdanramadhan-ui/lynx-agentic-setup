#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const ROOT_DIR = process.env.OMP_DISPATCH_ROOT ?? path.join(homedir(), ".cache", "omp-dispatch");
const SESSION_DIR = path.join(ROOT_DIR, "sessions");
const LEDGER_PATH = path.join(ROOT_DIR, "sessions.jsonl");

function readLedger() {
  if (!existsSync(LEDGER_PATH)) return [];
  return readFileSync(LEDGER_PATH, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function collectFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectFiles(full));
    else results.push(full);
  }
  return results;
}

function findActiveSessionIds(candidateIds) {
  const active = new Set();
  if (candidateIds.length === 0) return active;
  if (process.platform === "win32") {
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='omp.exe'\" | Select-Object -ExpandProperty CommandLine";
    const res = spawnSync("powershell.exe", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
    if (res.status !== 0 || !res.stdout) return active;
    for (const id of candidateIds) {
      if (res.stdout.includes(id)) active.add(id);
    }
    return active;
  }
  const res = spawnSync("ps", ["-eo", "args"], { encoding: "utf8" });
  if (res.status !== 0 || !res.stdout) return active;
  for (const id of candidateIds) {
    if (res.stdout.includes(id)) active.add(id);
  }
  return active;
}

const args = process.argv.slice(2);
const entries = readLedger();
const ownedIds = new Set(entries.map((entry) => entry.sessionId));

if (args.length > 0) {
  const foreign = args.filter((id) => !ownedIds.has(id));
  if (foreign.length > 0) {
    console.error(`REFUSED not dispatched by omp-dispatch (absent from ${LEDGER_PATH}): ${foreign.join(" ")}`);
    process.exit(65);
  }
}

const targets = args.length > 0 ? [...new Set(args)] : [...ownedIds];
if (targets.length === 0) {
  console.log("CLEAN no dispatched OMP subagent sessions to remove");
  process.exit(0);
}

const activeIds = findActiveSessionIds(targets);
const allFiles = collectFiles(SESSION_DIR);
const removedIds = new Set();
let hadBusy = false;

for (const id of targets) {
  if (activeIds.has(id)) {
    hadBusy = true;
    console.log(`BUSY ${id} kept: omp process still active`);
    continue;
  }
  const matched = allFiles.filter((file) => path.basename(file).includes(id));
  for (const file of matched) rmSync(file, { force: true });
  removedIds.add(id);
  console.log(`DELETED ${id} (${matched.length} files)`);
}

const remaining = entries.filter((entry) => !removedIds.has(entry.sessionId));
writeFileSync(
  LEDGER_PATH,
  remaining.length > 0 ? `${remaining.map((entry) => JSON.stringify(entry)).join("\n")}\n` : "",
  "utf8",
);

process.exit(hadBusy ? 3 : 0);
