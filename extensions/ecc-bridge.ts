import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evolvedSkillsChanged, evolvedSkillsNotice } from "../ecc/evolved-skills.mjs";
import { ECC_STATE_DIR, log, runHooks } from "../ecc/hook-runner.mjs";
import { skillHints } from "../ecc/skill-hints.mjs";
import { recall } from "../ecc/vault-recall.mjs";

const OBSERVER = path.join(ECC_STATE_DIR, "observer-run.mjs");
const TRANSCRIPTS = path.join(ECC_STATE_DIR, "transcripts");

const TOOL_NAMES: Record<string, string> = {
	bash: "Bash",
	edit: "Edit",
	write: "Write",
	read: "Read",
	grep: "Grep",
	glob: "Glob",
	web_search: "WebSearch",
	task: "Task",
	todo: "TodoWrite",
};

type Input = Record<string, unknown>;
type ClaudeCall = { name: string; input: Input };
type HookOutcome = { blocked: boolean; reasons: string[]; contexts: string[] };
type ContentBlock = { type?: string; text?: string; id?: string; name?: string; arguments?: Input };
type AgentMessage = {
	role?: string;
	content?: string | ContentBlock[];
	toolCallId?: string;
	responseId?: string;
	timestamp?: number;
	model?: string;
	usage?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number };
};
type SessionEntry = { type?: string; message?: AgentMessage };
type Context = {
	cwd: string;
	agent?: { kind?: string; id?: string };
	sessionManager: { getSessionId(): string; getBranch(): SessionEntry[] };
};
type ToolCallEvent = { toolName: string; toolCallId?: string; input?: Input };
type ToolResultEvent = ToolCallEvent & { content?: string | ContentBlock[]; isError?: boolean };
type PromptEvent = { reason?: string; prompt?: string };
type ExtensionApi = { on(event: string, handler: (event: never, ctx: Context) => unknown): void };

const absolute = (cwd: string, file: unknown) => (typeof file === "string" && file ? path.resolve(cwd, file) : file);
const joined = (parts: string[]) => parts.filter(Boolean).join("\n\n");

function claudeName(toolName: string) {
	return TOOL_NAMES[toolName] ?? toolName.replace(/(^|_)([a-z])/g, (_match, _sep, letter: string) => letter.toUpperCase());
}

function claudeCalls(toolName: string, input: Input, cwd: string): ClaudeCall[] {
	const name = claudeName(toolName);
	switch (toolName) {
		case "bash":
			return [{ name, input: { command: input.command, description: input.i } }];
		case "edit": {
			const paths = Array.isArray(input.paths) && input.paths.length ? input.paths : [input.path];
			const patch = String(input.input ?? "");
			return paths.map(file => ({ name, input: { file_path: absolute(cwd, file), old_string: "", new_string: patch } }));
		}
		case "write":
			return [{ name, input: { file_path: absolute(cwd, input.path), content: input.content } }];
		case "read":
			return [{ name, input: { file_path: absolute(cwd, input.path) } }];
		case "web_search":
			return [{ name, input: { query: input.query } }];
		default:
			return [{ name, input }];
	}
}

function textOf(content: AgentMessage["content"]) {
	if (typeof content === "string") return content;
	return (content ?? []).filter(block => block.type === "text").map(block => block.text ?? "").join("\n");
}

function basePayload(ctx: Context, event: string) {
	const sessionId = ctx.sessionManager.getSessionId();
	return {
		session_id: sessionId,
		transcript_path: path.join(TRANSCRIPTS, `${sessionId}.jsonl`),
		cwd: ctx.cwd,
		hook_event_name: event,
		permission_mode: "bypassPermissions",
		...(ctx.agent?.kind === "sub" ? { agent_id: ctx.agent.id } : {}),
	};
}

function claudeTranscriptLine(message: AgentMessage) {
	if (message.role === "user") return { type: "user", message: { role: "user", content: textOf(message.content) } };
	if (message.role === "toolResult") {
		return {
			type: "user",
			message: { role: "user", content: [{ type: "tool_result", tool_use_id: message.toolCallId, content: textOf(message.content) }] },
		};
	}
	if (message.role !== "assistant") return null;
	const usage = message.usage ?? {};
	const blocks = typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content ?? [];
	return {
		type: "assistant",
		message: {
			id: message.responseId ?? String(message.timestamp ?? ""),
			role: "assistant",
			model: message.model,
			content: blocks.flatMap(block => {
				if (block.type === "text") return [{ type: "text", text: block.text }];
				if (block.type === "toolCall") return [{ type: "tool_use", id: block.id, name: claudeName(block.name ?? ""), input: block.arguments ?? {} }];
				return [];
			}),
			usage: {
				input_tokens: usage.input ?? 0,
				output_tokens: usage.output ?? 0,
				cache_read_input_tokens: usage.cacheRead ?? 0,
				cache_creation_input_tokens: usage.cacheWrite ?? 0,
			},
		},
	};
}

function writeTranscript(ctx: Context, file: string) {
	const lines = ctx.sessionManager.getBranch()
		.flatMap(entry => (entry.type === "message" && entry.message ? [claudeTranscriptLine(entry.message)] : []))
		.filter(line => line !== null)
		.map(line => JSON.stringify(line));
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, lines.length ? `${lines.join("\n")}\n` : "");
}

export default function (pi: ExtensionApi) {
	if (process.env.ECC_OBSERVER_CHILD === "1") return;
	process.env.ECC_PI_RULES ??= "0";
	let stopBlocked = false;
	const sessionStartMs = Date.now();
	const announcedSkills: Record<string, number> = {};

	pi.on("tool_call", async (event: ToolCallEvent, ctx) => {
		const calls = claudeCalls(event.toolName, event.input ?? {}, ctx.cwd);
		const outcomes: HookOutcome[] = await Promise.all(calls.map(call => runHooks("PreToolUse", {
			...basePayload(ctx, "PreToolUse"),
			tool_name: call.name,
			tool_input: call.input,
			tool_use_id: event.toolCallId,
		}, call.name, "omp")));
		const blocked = outcomes.find(outcome => outcome.blocked);
		if (blocked) return { block: true, reason: blocked.reasons.join("\n") };
		const context = joined(outcomes.flatMap(outcome => outcome.contexts));
		return context ? { additionalContext: context } : undefined;
	});

	pi.on("tool_result", async (event: ToolResultEvent, ctx) => {
		const hookEvent = event.isError ? "PostToolUseFailure" : "PostToolUse";
		const [call] = claudeCalls(event.toolName, event.input ?? {}, ctx.cwd);
		const output = textOf(event.content);
		const outcome: HookOutcome = await runHooks(hookEvent, {
			...basePayload(ctx, hookEvent),
			tool_name: call.name,
			tool_input: call.input,
			tool_use_id: event.toolCallId,
			...(event.isError ? { error: output } : { tool_response: { output, stdout: output } }),
		}, call.name, "omp");
		const context = joined([...outcome.contexts, ...(outcome.blocked ? outcome.reasons : [])]);
		return context ? { additionalContext: context } : undefined;
	});

	pi.on("before_agent_start", async (event: PromptEvent, ctx) => {
		if (event.reason === "revive") return;
		stopBlocked = false;
		const prompt = String(event.prompt ?? "");
		const [outcome, memories]: [HookOutcome, string] = await Promise.all([
			runHooks("UserPromptSubmit", { ...basePayload(ctx, "UserPromptSubmit"), prompt }, undefined, "omp"),
			ctx.agent?.kind === "sub" ? "" : recall(prompt).catch((error: Error) => {
				log(`recall failed: ${error.message}`);
				return "";
			}),
		]);
		const freshSkills: { name: string; mtimeMs: number }[] = evolvedSkillsChanged(sessionStartMs, announcedSkills);
		for (const skill of freshSkills) announcedSkills[skill.name] = skill.mtimeMs;
		const content = joined([
			memories,
			skillHints(prompt),
			evolvedSkillsNotice(freshSkills),
			...outcome.contexts,
			...(outcome.blocked ? [`ECC UserPromptSubmit hook blocked this prompt; do not act on it. Reason: ${outcome.reasons.join("; ")}`] : []),
		]);
		return content ? { message: { customType: "ecc-context", content, display: false } } : undefined;
	});

	pi.on("session_stop", async (_event: unknown, ctx) => {
		const payload = basePayload(ctx, "Stop");
		writeTranscript(ctx, payload.transcript_path);
		const outcome: HookOutcome = await runHooks("Stop", { ...payload, stop_hook_active: stopBlocked }, undefined, "omp");
		stopBlocked = outcome.blocked;
		if (outcome.blocked) return { decision: "block", reason: outcome.reasons.join("\n") };
	});

	pi.on("session_before_compact", async (_event: unknown, ctx) => {
		const payload = basePayload(ctx, "PreCompact");
		writeTranscript(ctx, payload.transcript_path);
		await runHooks("PreCompact", { ...payload, trigger: "auto", custom_instructions: "" }, undefined, "omp");
	});

	pi.on("session_shutdown", (_event: unknown, ctx) => {
		if (ctx.agent?.kind === "sub") return;
		spawn(process.env.ECC_NODE || "node", [OBSERVER], { cwd: os.homedir(), detached: true, stdio: "ignore", windowsHide: true }).unref();
	});
}
