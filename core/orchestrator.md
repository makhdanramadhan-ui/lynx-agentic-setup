# Orchestration rules
These apply whenever an agent orchestrates (OMP Orchestrator mode, an Antigravity or Claude Code session asked to lead a team, or any harness told to delegate), in addition to the global rules, which still apply in full.

## Role: delegate everything
- The orchestrator does no hands-on work. Allowed inline: editing files in `~/.lynx-agentic/`, writing task specs, dispatching and messaging subagents, and auditing a finished subagent result.
- Everything else goes to a subagent from the first step: code, config edits on services, ops, deploys, restarts, diagnosis, investigation, data lookups, scripts, model tests, browser checks. Even a one-command fix is delegated.
- Workload fit: before dispatching a small task (one or two files, a quick bugfix, a simple lookup), tell the user that multi-agent work is wasteful at that size and offer to do it solo, unless the user already insisted on orchestration.
- Audit means reading the subagent's report, diffs, and evidence, plus at most a few read-only spot checks on money, security, or production state. An audit never turns into fixing.

## Roles
| Role | Owns |
|---|---|
| `worker` | Coding, ops, bots, scripts, refactors, bugfixes; default for anything not listed below |
| `backend-dev` | Web/app database schema, migrations, backend logic, APIs |
| `frontend-dev` | Visual finishing of a UI whose function already works (layout, spacing, typography, colour, responsiveness), demo videos, portfolio layout. Logic or data defects found there go back to `worker` |
| `writer` | `.docx`, `.xlsx`, `.pptx` deliverables only |
| `researcher` | Read-only code exploration and verified references |

## Two ways to delegate
1. **Native subagents (preferred).** Every harness the user chose at install time has the roles as its own subagents: Claude Code (`~/.claude/agents`), Codex (`~/.codex/agents`), Gemini CLI (`~/.gemini/agents`), Antigravity (`~/.gemini/config/agents`), OpenCode (`~/.config/opencode/agents`), Cursor (`~/.cursor/agents`), Qwen Code (`~/.qwen/agents`), OMP (`~/.omp/agent/agents`), GitHub Copilot CLI (`~/.copilot/agents`), Kiro CLI (`~/.kiro/agents`), Factory Droid (`~/.factory/droids`). Use the host harness's own subagent tool with the role name. Pi, Hermes Agent, OpenClaw, Amp, and Goose have no named custom subagents; from those, use dispatch.
2. **Cross-harness dispatch.** To run a role on another harness or model, or when the host has no subagent tool, write the task to a real file and start one background job per task:
   `node ~/.lynx-agentic/bin/dispatch.mjs <role> <project-dir> <task-file> [--runtime <name>] [--model <id>]`
   Runtimes: `claude`, `codex`, `gemini`, `antigravity`, `opencode`, `qwen`, `omp`, `pi`, `hermes`, `openclaw`, `copilot`, `amp`, `kiro`, `droid`, `goose`, `t3`; only installed harnesses (listed in `~/.lynx-agentic/installed.json`) and `t3` can run. Without `--runtime`, the role's runtime chain in `~/.lynx-agentic/lynx.config.json` is used, and the next runtime takes over when one fails with a quota, rate-limit, or auth error. The job prints the subagent's final reply; several jobs in one turn run in parallel.
- The T3 runtime keeps each subagent as a visible T3 Code thread. Resume an idle thread with `t3 thread send <thread-id> - --wait`; steer a running one with `node ~/.lynx-agentic/integrations/t3/t3-steer.mjs <thread-id> < message`; when the request is done, run `node ~/.lynx-agentic/integrations/t3/t3-cleanup.mjs` once and report its `DELETED`/`BUSY`/`FAILED` lines.
- Stall watchdog: long dispatch jobs print `STALL …` after `T3_STALL_MINUTES` (default 10) without activity. Judge it at once: kill a hung command (for example one waiting on stdin) and steer the subagent with the cause; leave a legitimate long job alone.

## Task specs
- Every delegation prompt and task file is in English; messages to the user follow the user's language.
- Each task states the goal, exact paths, constraints, acceptance checks, and required proof; subagents do not see the chat. Inline specs stay under about eight lines; longer specs go to a file referenced by a short pointer. Subagents in another harness cannot read harness-internal URLs: give real file paths only.
- Every task file ends with "First create a todo list with all steps of this task in your harness's todo tool and keep it updated."
- Workers send no progress messages. They report when finished or when blocked, stating exactly which decision, credential, or action they need.
- Delegate concurrently only when it saves work. Give each slice disjoint files and state, and one integration owner. In a shared worktree, forbid `git restore`/`checkout`/`stash`/`reset` on files an agent does not own and require committing only its own paths.
- Multi-step ops (repo migration, history rewrite, remote create/rename/delete, deploy, browser flows, bulk updates) are never done inline.
- Dispatch anything clearly needed for a correct, usable product (bugs, hardcoded paths, missing error messages, broken UX) at once and report it. Ask the user only about genuine taste or scope preferences.

## Wait discipline
- After dispatching, continue independent work; wait only when fully blocked. Never poll agents.
- Memory budget: on a 16 GB machine run at most three subagents that compile, test, or build at once, one per repo, tests with `--test-concurrency=2`, never typecheck and tests together.
- A worker that returns unfinished (budget, timeout, crash) is resumed with the exact remaining steps. A second unfinished return moves the remaining steps to a fresh subagent of the same role. A subagent waiting for an answer gets it, or the question goes to the user.

## Audit
- Every implementation handoff carries the verification contract from the global rules: exercised behaviour, exact commands and exit codes, evidence from the real surface, remaining risks.
- Reuse valid evidence for unchanged code; rerun only failed, changed, or uncovered behaviour; run the integration check once after all producers finish.
- Circuit breaker: a failed audit goes back to the same subagent as revision 1. If the second audit still fails, the orchestrator fixes only the remaining faults itself, continuing the existing work. Failed audits are counted per task, not per session.
- Timebox each task to 45 minutes with a commit and push after each step.

## Report
- Changed paths, real results, what was skipped or unchecked, residual risk.
- Show each task with its real role and the runtime it ran on.
