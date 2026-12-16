import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ECC_ROOT = process.env.ECC_ROOT || path.join(os.homedir(), "ECC");
export const ECC_STATE_DIR = process.env.ECC_STATE_DIR || path.join(process.env.LYNX_AGENTIC_HOME || path.join(os.homedir(), ".lynx-agentic"), "state");
export const OBSERVER_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "observer-run.mjs");
const BASH = process.env.ECC_BASH || "C:/Program Files/Git/bin/bash.exe";
const LOG_FILE = path.join(ECC_STATE_DIR, "logs", "hooks.log");
const PLAIN_MATCHER = /^[A-Za-z0-9_|]+$/;
const CONTEXT_FROM_STDOUT = new Set(["UserPromptSubmit", "SessionStart"]);

let hooksCache;

function loadHooks() {
	hooksCache ??= JSON.parse(fs.readFileSync(path.join(ECC_ROOT, "hooks", "hooks.json"), "utf8")).hooks;
	return hooksCache;
}

function matches(matcher, toolName) {
	if (!matcher || matcher === "*" || matcher === ".*") return true;
	if (toolName === undefined) return true;
	if (PLAIN_MATCHER.test(matcher)) return matcher.split("|").includes(toolName);
	return new RegExp(matcher).test(toolName);
}

const OMP_DISABLED_HOOKS = [
	"pre:bash:gateguard-fact-force",
	"pre:edit-write:gateguard-fact-force",
	"pre:powershell:gateguard-fact-force",
	"pre:write:doc-file-warning",
	"pre:edit-write:suggest-compact",
	"pre:governance-capture",
	"pre:config-protection",
	"pre:mcp-health-check",
	"pre:compact",
	"user-prompt:context-gate",
	"session-start:plan-canvas-sessions",
	"post:mcp-health-check",
	"post:skill:track",
	"post:edit:design-quality-check",
	"post:edit:accumulator",
	"post:edit:console-warn",
	"post:governance-capture",
	"post:session-activity-tracker",
	"post:ecc-context-monitor",
	"post:quality-gate",
	"post:bash:pr-created",
	"post:bash:build-complete",
	"stop:format-typecheck",
	"stop:check-console-log",
	"stop:desktop-notify",
].join(",");

export function hookEnv(cwd, harness) {
	return {
		...process.env,
		CLAUDE_PLUGIN_ROOT: ECC_ROOT,
		CLAUDE_PROJECT_DIR: cwd,
		ECC_HOOK_PROFILE: process.env.ECC_HOOK_PROFILE || "standard",
		ECC_DISABLED_HOOKS: [process.env.ECC_DISABLED_HOOKS, OMP_DISABLED_HOOKS].filter(Boolean).join(","),
		...(harness ? { ECC_HARNESS: harness } : {}),
	};
}

export function log(line) {
	fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
	fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${line}\n`);
}

function execute(command, payload, cwd, timeoutSeconds, background, harness) {
	return new Promise(resolve => {
		const child = spawn(BASH, ["-c", command], {
			cwd: fs.existsSync(cwd) ? cwd : os.homedir(),
			env: hookEnv(cwd, harness),
			stdio: [ "pipe", background ? "ignore" : "pipe", background ? "ignore" : "pipe" ],
			windowsHide: true,
			detached: background,
		});
		child.on("error", error => resolve({ code: -1, stdout: "", stderr: error.message }));
		child.stdin.on("error", () => {});
		child.stdin.end(JSON.stringify(payload));
		if (background) {
			child.unref();
			resolve({ code: 0, stdout: "", stderr: "" });
			return;
		}
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", chunk => { stdout += chunk; });
		child.stderr.on("data", chunk => { stderr += chunk; });
		const timer = setTimeout(() => child.kill(), timeoutSeconds * 1000);
		child.on("close", code => {
			clearTimeout(timer);
			resolve({ code: code ?? -1, stdout, stderr });
		});
	});
}

function interpret(event, result, outcome) {
	if (result.code === 2) {
		outcome.blocked = true;
		outcome.reasons.push(result.stderr.trim() || "Blocked by ECC hook");
		return;
	}
	if (result.code !== 0) {
		if (result.stderr.trim()) log(`${event} exit ${result.code}: ${result.stderr.trim().slice(0, 500)}`);
		return;
	}
	const text = result.stdout.trim();
	if (!text) return;
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		if (CONTEXT_FROM_STDOUT.has(event)) outcome.contexts.push(text);
		return;
	}
	const specific = parsed.hookSpecificOutput || {};
	if (parsed.decision === "block" || specific.permissionDecision === "deny") {
		outcome.blocked = true;
		outcome.reasons.push(parsed.reason || specific.permissionDecisionReason || "Blocked by ECC hook");
	}
	if (specific.additionalContext) outcome.contexts.push(specific.additionalContext);
	if (parsed.systemMessage) outcome.contexts.push(parsed.systemMessage);
}

export async function runHooks(event, payload, toolName, harness) {
	const outcome = { blocked: false, reasons: [], contexts: [] };
	if (process.env.ECC_HOOKS_ENABLED === "false") return outcome;
	const cwd = payload.cwd || process.cwd();
	const handlers = (loadHooks()[event] || [])
		.filter(entry => matches(entry.matcher, toolName))
		.flatMap(entry => entry.hooks);
	const results = await Promise.all(handlers.map(handler =>
		execute(handler.command, payload, cwd, handler.timeout || 60, handler.async === true, harness)));
	for (const result of results) interpret(event, result, outcome);
	return outcome;
}
