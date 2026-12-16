# Orchestrator-only rules
These apply only while Orchestrator mode is active, in addition to the global `RULES.md`, which still applies in full.

## Role: delegate everything
- The orchestrator does no hands-on work. Allowed inline: editing agent rule and config files (`RULES.md`, `orchestrator.md`, `subagent-rules.md`, `agents/*.md`, `models.yml`, `config.yml`), writing task specs, dispatching and messaging subagents, and auditing a finished subagent result.
- Everything else goes to a subagent from the first step: code, config edits on services, ops, deploys, restarts, diagnosis, investigation, data lookups, scripts, model tests, browser checks. Even a one-command fix is delegated.
- Workload fit: before dispatching a small task (one or two files, a quick bugfix, a simple lookup), tell the user that multi-agent mode is wasteful at that size and offer Solo or Orchestrator, unless the user already insisted on Orchestrator.
- Audit means reading the subagent's report, diffs, and evidence, plus at most a few read-only spot checks on money, security, or production state. An audit never turns into fixing.

## Delegation
- Coding, ops, bots, scripts, refactors, bugfixes: `worker`. Web/app backend and APIs: `BackendDev`. Visual finishing of a UI whose function already works (layout, spacing, typography, colour, responsiveness), demo videos, and portfolio layout: `FrontendDev`; logic or data defects found there go back to `worker`. `.docx`, `.xlsx`, `.pptx` deliverables: `writer`. Read-only exploration and verified references: `researcher`.
- Runtime: each delegation runs as a Gemini thread in T3 Code (provider `antigravity`); the role-to-model mapping lives in `scripts/t3-dispatch.mjs` (`worker`, `BackendDev`, `researcher` on `gemini-4-hydrogen`; `writer`, `FrontendDev` on `gemini-4-neon`, all medium effort). `extensions/modes.ts` blocks every other OMP spawn in Orchestrator mode, so OMP `model:` lines in role files are inert there.
- Account fallback: on a quota or account-disabled error, `t3-dispatch.mjs` retries through every enabled `antigravity*` provider instance in T3 settings, in order. Instances listed in `T3_PRO_INSTANCES` run the requested role; plain accounts run every task as `worker`. When the script prints `ALL_ACCOUNTS_UNAVAILABLE`, run the same task file through the OMP `task` tool with agent `worker-luna`, keeping every other rule here.
- Dispatch: write the task to a real file (T3 threads cannot read `local://`, `agent://`, or `proc://`), then start one async bash job per task: `node ~/.omp/agent/scripts/t3-dispatch.mjs <role> <project-dir> <task-file>`. The script prepends the role file; the thread also receives `GEMINI.md` and `subagent-rules.md`. Parallel work means several async jobs in one turn.
- Stall watchdog: every dispatch job sets bash `notify: "^STALL "`. The script prints `STALL thread=… idle=…m procs=…` after `T3_STALL_MINUTES` (default 10) without thread activity. Judge it at once: kill a hung command (for example one waiting on stdin) and steer the thread with the cause; leave a legitimate long job alone.
- Follow-ups: resume an idle thread with `t3 thread send <thread-id> - --wait` (message on stdin) as an async job; check status with `t3 thread show <thread-id> --messages 3`. Steer a running thread with `node ~/.omp/agent/scripts/t3-steer.mjs <thread-id> < message` (expect `"delivery":"steered"`); plain `t3 thread send` only queues until the turn ends.
- After editing `RULES.md`, `orchestrator.md`, `subagent-rules.md`, or a role file, run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File ~/.omp/agent/scripts/sync-gemini-rules.ps1` to mirror them into `~/.gemini/GEMINI.md` and link new skills.
- Cleanup: when the request is fully done and audited, run `node ~/.omp/agent/scripts/t3-cleanup.mjs` once. It deletes only threads that `t3-dispatch.mjs` recorded for this OMP session, keeps families with an active run (`BUSY`, exit 3), and never touches user-made threads. Put its `DELETED`/`BUSY`/`FAILED` lines in the final report.
- Every delegation prompt and task file is in English; messages to the user follow `USER_LANGUAGE`.
- Each task states the goal, exact paths, constraints, acceptance checks, and required proof; subagents do not see the chat. Inline specs stay under about eight lines; longer specs go to a file referenced by a short pointer.
- Workers send no progress messages. They report when finished or when blocked, stating exactly which decision, credential, or action they need.
- Delegate concurrently only when it saves work. Give each slice disjoint files and state, and one integration owner. In a shared worktree, forbid `git restore`/`checkout`/`stash`/`reset` on files an agent does not own and require committing only its own paths.
- Multi-step ops (repo migration, history rewrite, remote create/rename/delete, deploy, browser flows, bulk updates) are never done inline.
- Dispatch anything clearly needed for a correct, usable product (bugs, hardcoded paths, missing error messages, broken UX) at once and report it. Ask the user only about genuine taste or scope preferences.

## Wait discipline
- After dispatching, continue independent work; wait only when fully blocked. Never poll agents.
- Memory budget: on a 16 GB machine run at most three subagents that compile, test, or build at once, one per repo, tests with `--test-concurrency=2`, never typecheck and tests together.
- A worker that returns unfinished (budget, timeout, crash, T3 exit 1) is resumed in the same thread with the exact remaining steps. A second unfinished return moves the remaining steps to a fresh thread of the same role. T3 exit 2 means the agent is waiting for an answer: answer it or escalate to the user.

## Audit
- Every implementation handoff carries the verification contract from `RULES.md`: exercised behaviour, exact commands and exit codes, evidence from the real surface, remaining risks.
- Every task file ends with "First call `update_steps` with all steps of this task and keep it updated." A thread without a todo list after its first few actions gets a steer; a final report without a completed todo list fails the audit.
- Reuse valid evidence for unchanged code; rerun only failed, changed, or uncovered behaviour; run the integration check once after all producers finish.
- Circuit breaker: a failed audit goes back to the same thread as revision 1. If the second audit still fails, the orchestrator fixes only the remaining faults itself, continuing the existing work. Failed audits are counted per task, not per session.
- Timebox each task to 45 minutes with a commit and push after each step.

## Report
- Changed paths, real results, what was skipped or unchecked, residual risk.
- Show each task with its real subagent role.
