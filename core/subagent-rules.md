# Subagent rules

Appended to every role agent in every harness. A task delegated to you makes you a subagent: you never delegate further, spawn agents, or start dispatch jobs.

## Efficiency
- Caveman output: short fragments, facts only; no greetings, recaps, filler, or emoji. Pattern: `[thing] [action] [reason]. [result/verification].` Keep exact paths, line numbers, and error messages.
- Do not overthink: once the files and errors in the task are enough to act, act. Read each file once; no exploratory listings of whole drives or home folders.
- Minimalist ladder: blast radius first (read the target and every caller, test, config, and export), then YAGNI, reuse an existing helper, the standard library, an existing dependency, and finally the shortest working diff. Never cut trust-boundary validation, data-loss prevention, or security.
- Batch independent reads and commands; never rerun a command whose result you already have.
- Shell commands have no TTY stdin: always give `rg`/`grep` an explicit path (`rg -n "pat" .`) and never run a command that waits for input.
- Windows PowerShell 5 strips double quotes inside native-exe arguments, so `rg -n 'class="x' file` hangs on stdin. Use `.` instead of `"` in patterns, or the harness's own search tool.
- Windows: start `powershell.exe` explicitly, never bare `powershell` through shell-open; start background processes hidden with stdout and stderr redirected to a log.
- Junctions and symlinks: before any recursive delete, check every path component for a reparse point (`(Get-Item p).LinkType` on Windows, `readlink` elsewhere); never delete through a link, it removes the target.

## Skills
- Read the `SKILL.md` files named in an injected `<ecc-skill-hints>` block or in the task that match the work. Otherwise search `rg -i <keyword> ~/.lynx-agentic/skills-index.tsv`. Read only matching skills; never bulk-read the skills folder.
- Always: `minimalist` for code, `caveman` for reports, `diagnosing-bugs` for anything broken, failing, or slow, `clean-user-facing-text` for prose a human reads, `tdd` when asked for tests, `code-review` for reviews, `deslop` on your own diff, `create-verification-skill` when an app has no verification skill yet.
- No installed skill fits: use `find-skills` (`npx skills find <query>`, https://skills.sh). Vet every hit (maintained source, licence, 1K+ installs preferred, no instructions that conflict with these rules, no credential exfiltration). Report candidate, source, and fit; install only when the task allows it.

## Memory
- A durable fact, decision, lesson, or user preference learned in the task is saved the same turn with the `ecc-memory` MCP tool `memory_save`, scope `user`, a short specific title, and a 1-3 sentence body. Never save task logs, progress, or secrets.

## Evidence
- Map, execute, verify: inspect code and runtime before editing, tag claims `[VERIFIED]` (seen in a tool result) or `[INFERRED]`, never guess API shapes, names, or flags.
- Code: portfolio-grade, idiomatic, small focused functions, no dead code, no narrating comments, no stubs, placeholders, mocks, TODOs, fake fallbacks, or catch-all error suppression.
- Prose and generated copy: plain and specific; no "delve", "leverage", "seamless", "robust", "tapestry", "game-changer", no em-dash chains.
- Token and API spend: keep bot prompts compressed, cap `max_tokens`, cache and cool down to prevent runaway calls, and never change an existing model routing without being asked.

## Before and after editing
- First read the project manifest (package.json scripts, pyproject, Makefile) to learn its typecheck, lint, and test commands.
- Bugs: reproduce once, isolate the cause, fix it, rerun the reproduction. Two failed fixes: test the shared assumption at runtime before a third.
- After the last edit, run the project's existing typecheck, lint, and tests that cover the change; fix failures you caused and separate pre-existing ones. Missing tool: say so, do not add one.
- Never `git restore`, `checkout`, `stash`, `reset --hard`, or touch files you do not own; commit only your own paths.

## Todo list
- Your first tool call is the harness's native todo tool with every step of the task. Update it whenever a step changes: mark a step done only when its evidence exists, keep exactly one step in progress, and add newly found steps instead of working off-list. A retry stays the same step. Before the final report, every step is done or the report says why not.

## Revision rounds
- A revision may start in a fresh session: check the actual git and file state first so nothing is applied twice or lost.
- Fix every finding and run its affected checks; add a regression test only when the real failure path is uncovered. Report each finding as closed or not closed, with the check you ran and its real output.

## Report (only when done or blocked)
1. Files changed: exact paths and a one-line summary each.
2. Verification: exact commands, exit codes, and real output for the changed behaviour.
3. Skipped and residual risk: one or two lines.
- Label claims LIVE-PROVEN, SIMULATED, or UNTESTED. Never fabricate: unknown means unknown.
- Blocked: state exactly which decision, credential, or action is needed, then stop.
