#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SKILLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST = path.join(SKILLS_DIR, "manifest.tsv");
const VENDORED = path.join(SKILLS_DIR, "vendored");

const { values: options } = parseArgs({
  options: {
    home: { type: "string", default: homedir() },
    source: { type: "string", multiple: true },
    agent: { type: "string", multiple: true },
    "dry-run": { type: "boolean", default: false },
  },
});

const home = path.resolve(options.home);
const target = path.join(home, ".agents", "skills");
const dryRun = options["dry-run"];
const log = (message) => console.log(`${dryRun ? "[dry-run] " : ""}${message}`);

function readManifest() {
  const [, ...rows] = readFileSync(MANIFEST, "utf8").trim().split(/\r?\n/);
  const bySource = new Map();
  for (const row of rows) {
    const [name, source] = row.split("\t");
    bySource.set(source, [...(bySource.get(source) ?? []), name]);
  }
  return bySource;
}

function installVendored() {
  for (const name of readdirSync(VENDORED)) {
    const destination = path.join(target, name);
    if (existsSync(destination)) {
      log(`keep existing ${destination}`);
      continue;
    }
    log(`copy vendored/${name} -> ${destination}`);
    if (dryRun) continue;
    mkdirSync(target, { recursive: true });
    cpSync(path.join(VENDORED, name), destination, { recursive: true });
  }
}

function installFromGitHub(source, names) {
  const agents = options.agent?.length ? ["-a", ...options.agent] : [];
  const args = ["-y", "skills", "add", source, "-g", "-y", "--no-telemetry", ...agents, "-s", ...names];
  log(`npx ${args.join(" ")}`);
  if (dryRun) return true;
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const spawnOptions = { stdio: "inherit", env };
  const result = process.platform === "win32" ? spawnSync(`npx ${args.join(" ")}`, { ...spawnOptions, shell: true }) : spawnSync("npx", args, spawnOptions);
  return result.status === 0;
}

const manifest = readManifest();
const wanted = options.source ? new Set(options.source) : null;
const failed = [];

if (!wanted || wanted.has("vendored")) installVendored();
for (const [source, names] of manifest) {
  if (source === "vendored" || source === "local" || (wanted && !wanted.has(source))) continue;
  if (!installFromGitHub(source, names)) failed.push(source);
}

const local = manifest.get("local") ?? [];
if (local.length) log(`${local.length} skills have no public source recorded and are not installed: ${local.join(", ")}`);
if (failed.length) {
  console.error(`failed sources: ${failed.join(", ")}; rerun with --source <owner/repo>`);
  process.exit(1);
}
