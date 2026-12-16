#!/usr/bin/env node
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const ROLES = {
  worker: "worker.md",
  writer: "writer.md",
  researcher: "researcher.md",
  backenddev: "BackendDev.md",
  frontenddev: "FrontendDev.md",
};

const DEFAULT_MODEL = "anthropic/claude-opus-5-5";
const DEFAULT_THINKING = "medium";
const FALLBACK_MODEL = "openai-codex/gpt-6.1-terra";
const FALLBACK_THINKING = "medium";
const LIMIT_ERROR = /rate.?limit|\b429\b|\b529\b|quota|exhausted|usage limit|limit reached|overloaded|insufficient.?credits|credit balance/i;

const OMP_AGENT_DIR = path.join(homedir(), ".omp", "agent");
const SUBAGENT_RULES = path.join(OMP_AGENT_DIR, "subagent-rules.md");
const ROOT_DIR = process.env.OMP_DISPATCH_ROOT ?? path.join(homedir(), ".cache", "omp-dispatch");
const SESSION_DIR = path.join(ROOT_DIR, "sessions");
const LEDGER_PATH = path.join(ROOT_DIR, "sessions.jsonl");

const USAGE = [
  `usage: omp-dispatch.mjs <${Object.keys(ROLES).join("|")}> <project-dir> <task-file|->`,
  "       omp-dispatch.mjs --resume <session-id> <project-dir> <message-file|->",
].join("\n");

function readInput(source) {
  return (source === "-" ? readFileSync(0, "utf8") : readFileSync(source, "utf8")).trim();
}

function loadRoleBody(roleFile) {
  const raw = readFileSync(path.join(OMP_AGENT_DIR, "agents", roleFile), "utf8");
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
}

function buildPrompt(roleName, task) {
  return [
    `ROLE: ${roleName} subagent dispatched by the T3 Antigravity orchestrator. Follow subagent-rules.md strictly. Do NOT enter OMP Orchestrator mode and do NOT spawn T3 threads or other subagents.`,
    loadRoleBody(ROLES[roleName]),
    `# Task\n\n${task}`,
  ].join("\n\n");
}

function parseArgs(argv) {
  if (argv[0] === "--resume") {
    const [, sessionId, dir, messageFile] = argv;
    if (!sessionId || !dir || !messageFile) return null;
    return { resume: true, sessionId, dir, inputFile: messageFile, roleName: "resume" };
  }
  const [roleRaw, dir, taskFile] = argv;
  if (!roleRaw || !dir || !taskFile) return null;
  const roleName = roleRaw.toLowerCase();
  if (!ROLES[roleName]) return null;
  return { resume: false, sessionId: randomUUID(), dir, inputFile: taskFile, roleName };
}

function runOmp({ sessionId, dir, model, thinking, resume, promptFile }) {
  const ompArgs = [
    "-p",
    "--cwd", dir,
    "--model", model,
    "--thinking", thinking,
    "--no-pty",
    "--session-dir", SESSION_DIR,
    "--append-system-prompt", SUBAGENT_RULES,
    ...(resume ? ["-r", sessionId] : ["--session-id", sessionId]),
    `@${promptFile}`,
  ];
  const env = { ...process.env, OMP_MODE: "" };
  return new Promise((resolve) => {
    const child = spawn("omp", ompArgs, { stdio: ["ignore", "pipe", "pipe"], env });
    let combined = "";
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      combined += text;
      process.stdout.write(text);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      combined += text;
      process.stderr.write(text);
    });
    child.on("error", (err) => {
      const msg = `omp-dispatch failed to start omp: ${err.message}\n`;
      process.stderr.write(msg);
      resolve({ code: 1, output: combined + msg });
    });
    child.on("close", (code, signal) => {
      if (signal) {
        const msg = `omp-dispatch terminated by signal ${signal}\n`;
        process.stderr.write(msg);
        resolve({ code: 1, output: combined + msg });
        return;
      }
      resolve({ code: code ?? 1, output: combined });
    });
  });
}

const parsed = parseArgs(process.argv.slice(2));
if (!parsed) {
  console.error(USAGE);
  process.exit(2);
}

const input = readInput(parsed.inputFile);
if (!input) {
  console.error("empty task/message input");
  process.exit(2);
}

const primaryModel = process.env.OMP_SUBAGENT_MODEL ?? DEFAULT_MODEL;
const primaryThinking = process.env.OMP_SUBAGENT_THINKING ?? DEFAULT_THINKING;
const fallbackModel = process.env.OMP_SUBAGENT_FALLBACK_MODEL ?? FALLBACK_MODEL;
const fallbackThinking = process.env.OMP_SUBAGENT_FALLBACK_THINKING ?? FALLBACK_THINKING;
const prompt = parsed.resume ? input : buildPrompt(parsed.roleName, input);

mkdirSync(SESSION_DIR, { recursive: true });
if (!parsed.resume) {
  const entry = {
    sessionId: parsed.sessionId,
    role: parsed.roleName,
    dir: parsed.dir,
    model: primaryModel,
    thinking: primaryThinking,
    createdAt: new Date().toISOString(),
  };
  appendFileSync(LEDGER_PATH, `${JSON.stringify(entry)}\n`, "utf8");
}

const promptFile = path.join(ROOT_DIR, `${parsed.sessionId}-${Date.now()}.md`);
writeFileSync(promptFile, `${prompt}\n`, "utf8");

try {
  process.stdout.write(`SESSION_ID=${parsed.sessionId} ROLE=${parsed.roleName} MODEL=${primaryModel} THINKING=${primaryThinking}\n`);
  const first = await runOmp({
    sessionId: parsed.sessionId,
    dir: parsed.dir,
    model: primaryModel,
    thinking: primaryThinking,
    resume: parsed.resume,
    promptFile,
  });
  if (first.code === 0) process.exit(0);

  if (primaryModel !== fallbackModel && LIMIT_ERROR.test(first.output)) {
    const fallbackSessionId = parsed.resume ? parsed.sessionId : randomUUID();
    if (!parsed.resume) {
      appendFileSync(
        LEDGER_PATH,
        `${JSON.stringify({
          sessionId: fallbackSessionId,
          role: parsed.roleName,
          dir: parsed.dir,
          model: fallbackModel,
          thinking: fallbackThinking,
          createdAt: new Date().toISOString(),
        })}\n`,
        "utf8",
      );
    }
    process.stdout.write(`FALLBACK from=${primaryModel} to=${fallbackModel} THINKING=${fallbackThinking} SESSION_ID=${fallbackSessionId}\n`);
    const second = await runOmp({
      sessionId: fallbackSessionId,
      dir: parsed.dir,
      model: fallbackModel,
      thinking: fallbackThinking,
      resume: parsed.resume,
      promptFile,
    });
    process.exit(second.code);
  }

  process.exit(first.code);
} finally {
  try { rmSync(promptFile, { force: true }); } catch {}
}
