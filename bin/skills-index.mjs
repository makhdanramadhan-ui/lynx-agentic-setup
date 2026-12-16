#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const HOME = homedir();
const LYNX_HOME = process.env.LYNX_AGENTIC_HOME ?? path.join(HOME, ".lynx-agentic");
const OUTPUT = process.env.SKILLS_INDEX ?? path.join(LYNX_HOME, "skills-index.tsv");
const MAX_DESCRIPTION = 200;
const SOURCES = [
  path.join(HOME, ".agents", "skills"),
  path.join(HOME, ".claude", "skills"),
  path.join(HOME, ".gemini", "config", "skills"),
  path.join(HOME, ".config", "opencode", "skills"),
  path.join(HOME, ".codex", "skills"),
  path.join(process.env.ECC_ROOT ?? path.join(HOME, "ECC"), "skills"),
  path.join(HOME, ".local", "share", "ecc-homunculus", "evolved", "skills"),
];

const oneLine = (text) => text.replace(/\s+/g, " ").trim();

function summarize(description) {
  const text = oneLine(description);
  const sentence = text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
  return sentence.length > MAX_DESCRIPTION ? `${sentence.slice(0, MAX_DESCRIPTION - 1)}…` : sentence;
}

function frontmatterField(source, field) {
  const block = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const match = block.match(new RegExp(`^${field}:\\s*(.*(?:\\r?\\n[ \\t]+.*)*)`, "m"));
  if (!match) return "";
  return oneLine(match[1].replace(/^[>|]-?\s*/, "")).replace(/^(["'])(.*)\1$/, "$2");
}

function* skillsIn(root) {
  if (!existsSync(root)) return;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const file = path.join(root, entry.name, "SKILL.md");
    if (!existsSync(file)) continue;
    const source = readFileSync(file, "utf8");
    yield { name: frontmatterField(source, "name") || entry.name, description: frontmatterField(source, "description"), file };
  }
}

const rows = new Map();
for (const root of SOURCES) {
  for (const skill of skillsIn(root)) {
    if (!rows.has(skill.name)) rows.set(skill.name, [skill.name, summarize(skill.description), skill.file.replaceAll("\\", "/")].join("\t"));
  }
}

const sorted = [...rows.values()].sort((a, b) => a.localeCompare(b));
mkdirSync(path.dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${sorted.join("\n")}\n`, "utf8");
console.log(`indexed ${sorted.length} skills in ${OUTPUT}`);
