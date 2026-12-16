import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evolvedSkillsChanged, evolvedSkillsNotice } from "./evolved-skills.mjs";
import { ECC_STATE_DIR, log, runHooks } from "./hook-runner.mjs";
import { skillHints } from "./skill-hints.mjs";
import { recall } from "./vault-recall.mjs";

const TRANSCRIPTS = path.join(ECC_STATE_DIR, "transcripts");
const PROMPT_STATE = path.join(ECC_STATE_DIR, "antigravity-prompts");
const MEMORY_SAVE_REMINDER = "Durable fact/decision/lesson/user preference learned here: save it the same turn with call_mcp_tool ecc-memory memory_save, scope user.";

const TOOLS = {
	run_command: args => ({ name: "Bash", input: { command: args.CommandLine } }),
	write_file: args => ({ name: "Write", input: { file_path: args.Path, content: args.Content } }),
	edit_file: args => ({ name: "Edit", input: { file_path: args.Path, old_string: args.Target, new_string: args.Replacement } }),
	read_file: args => ({ name: "Read", input: { file_path: args.Path } }),
	search_web: args => ({ name: "WebSearch", input: { query: args.query } }),
	invoke_subagent: args => ({ name: "Task", input: args }),
};

function claudeCall(toolCall) {
	const toClaude = TOOLS[toolCall.name];
	return toClaude ? toClaude(toolCall.args || {}) : { name: toolCall.name, input: toolCall.args || {} };
}

function claudeTranscript(source, sessionId) {
	const target = path.join(TRANSCRIPTS, `${sessionId}.jsonl`);
	if (!source || !fs.existsSync(source)) return target;
	const lines = fs.readFileSync(source, "utf8").split("\n").filter(Boolean).flatMap(line => {
		const step = JSON.parse(line);
		if (step.type === "USER_INPUT") return [{ type: "user", message: { role: "user", content: step.content } }];
		if (step.type !== "PLANNER_RESPONSE") return [];
		return [{
			type: "assistant",
			message: {
				id: `${sessionId}-${step.step_index}`,
				role: "assistant",
				model: step.model,
				content: [{ type: "text", text: step.content || "" }],
				usage: {
					input_tokens: step.input_tokens || 0,
					output_tokens: step.output_tokens || 0,
					cache_read_input_tokens: step.cache_read_tokens || 0,
				},
			},
		}];
	});
	fs.mkdirSync(TRANSCRIPTS, { recursive: true });
	fs.writeFileSync(target, lines.map(line => JSON.stringify(line)).join("\n") + (lines.length ? "\n" : ""));
	return target;
}

function basePayload(input, event) {
	return {
		session_id: input.conversationId,
		transcript_path: path.join(TRANSCRIPTS, `${input.conversationId}.jsonl`),
		cwd: input.cwd || input.workspacePaths?.[0] || os.homedir(),
		hook_event_name: event,
		permission_mode: "acceptEdits",
	};
}

function systemSteps(texts) {
	const text = texts.filter(Boolean).join("\n\n");
	return text ? { injectSteps: [{ systemMessage: { systemMessage: text } }] } : {};
}

function isNewPrompt(input) {
	const prompt = input.lastUserInput || "";
	const file = path.join(PROMPT_STATE, `${input.conversationId}.txt`);
	if (!prompt || (fs.existsSync(file) && fs.readFileSync(file, "utf8") === prompt)) return false;
	fs.mkdirSync(PROMPT_STATE, { recursive: true });
	fs.writeFileSync(file, prompt);
	return true;
}

function skillState(conversationId) {
	return path.join(PROMPT_STATE, `${conversationId}.skills.json`);
}

function writeSkillState(conversationId, state) {
	fs.mkdirSync(PROMPT_STATE, { recursive: true });
	fs.writeFileSync(skillState(conversationId), JSON.stringify(state));
}

function freshSkillsNotice(conversationId) {
	const file = skillState(conversationId);
	const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { startMs: Date.now(), announced: {} };
	const fresh = evolvedSkillsChanged(state.startMs, state.announced);
	for (const skill of fresh) state.announced[skill.name] = skill.mtimeMs;
	writeSkillState(conversationId, state);
	return evolvedSkillsNotice(fresh);
}

async function handle(input) {
	switch (input.hookEventName) {
		case "SessionStart": {
			const outcome = await runHooks("SessionStart", { ...basePayload(input, "SessionStart"), source: "startup" }, undefined, "antigravity");
			writeSkillState(input.conversationId, { startMs: Date.now(), announced: {} });
			return systemSteps(outcome.contexts);
		}
		case "PreInvocation": {
			const isFirstPrompt = !fs.existsSync(path.join(PROMPT_STATE, `${input.conversationId}.txt`));
			if (!isNewPrompt(input)) return {};
			const prompt = input.lastUserInput;
			const [outcome, memories] = await Promise.all([
				runHooks("UserPromptSubmit", { ...basePayload(input, "UserPromptSubmit"), prompt }, undefined, "antigravity"),
				recall(prompt),
			]);
			if (outcome.blocked) {
				return { injectSteps: [{ errorMessage: { userMessage: outcome.reasons.join("\n") } }], terminationBehavior: "terminate" };
			}
			return systemSteps([
				memories,
				skillHints(prompt),
				isFirstPrompt ? MEMORY_SAVE_REMINDER : "",
				freshSkillsNotice(input.conversationId),
				...outcome.contexts,
			]);
		}
		case "PreToolUse": {
			const call = claudeCall(input.toolCall);
			const outcome = await runHooks("PreToolUse", {
				...basePayload(input, "PreToolUse"),
				tool_name: call.name,
				tool_input: call.input,
				tool_use_id: input.toolCall.id,
			}, call.name, "antigravity");
			return outcome.blocked ? { decision: "deny", reason: outcome.reasons.join("\n") } : { decision: "allow" };
		}
		case "PostToolUse": {
			const call = claudeCall(input.toolCall);
			const event = input.error ? "PostToolUseFailure" : "PostToolUse";
			await runHooks(event, {
				...basePayload(input, event),
				tool_name: call.name,
				tool_input: call.input,
				tool_use_id: input.toolCall.id,
				...(input.error ? { error: input.error } : { tool_response: { output: "" } }),
			}, call.name, "antigravity");
			return {};
		}
		case "Stop": {
			claudeTranscript(input.transcriptPath, input.conversationId);
			await runHooks("Stop", { ...basePayload(input, "Stop"), stop_hook_active: false }, undefined, "antigravity");
			spawn(process.execPath, [path.join(ECC_STATE_DIR, "observer-run.mjs")], {
				cwd: os.homedir(),
				detached: true,
				stdio: "ignore",
				windowsHide: true,
			}).unref();
			return {};
		}
		default:
			return {};
	}
}

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
const fallback = input.hookEventName === "PreToolUse" ? { decision: "allow" } : {};
const result = await handle(input).catch(error => {
	log(`antigravity ${input.hookEventName}: ${error.stack || error.message}`);
	return fallback;
});
process.stdout.write(JSON.stringify(result));
