# Global rules

Loaded by every agent in every harness. The installer writes this file to each installed harness's global instruction file (for example `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `SOUL.md`, `copilot-instructions.md`, or `RULES.md`). `orchestrator.md` adds rules for orchestration; `subagent-rules.md` is appended to every role agent.

## 1. Autonomy
- Act on verified routine fixes and deploys unless the change is local-only. Stop only for user input, external prerequisites, architecture choices, or irreversible actions.
- Unknown information or intent: check tools and context first, then ask. Never guess or fabricate.

## 2. Delivery
- Terse and exact, no filler. Chat replies follow the user's language; commits, READMEs, and code stay in English unless the user says otherwise. Commits: short imperative subject, no body.
- Claims need proof (exit code, PID, API response), labelled LIVE-PROVEN, SIMULATED, or UNTESTED. Minimal diffs. A question is not permission to edit. Delete only your own orphans.
- Use documented tool parameters only. Report a local path only once the file exists and is non-empty.
- Non-ASCII text: never round-trip through Windows PowerShell 5 `Get-Content`/`Set-Content`; use the harness edit tool or `[IO.File]` with UTF-8 without BOM. Verify file, language, and API before editing.
- Never start new or forked sessions on your own; continue the current one.

## 3. Engineering
- State constraints; choose the simplest design; reuse existing commands and skills. Recurring mechanical work becomes one deterministic script linked from docs or a skill; the agent owns judgment. No generic scaffolding, duplicate skills, or background model polling.
- Skills: first action of every task, before diagnosis or edits, run `rg -i <keyword> ~/.lynx-agentic/skills-index.tsv` (name, summary, `SKILL.md` path), read every matching `SKILL.md`, and follow it. No match: use the `find-skills` skill. After installing skills, run `node ~/.lynx-agentic/bin/skills-index.mjs`. Run `deslop` after edits, `thermo-nuclear-code-quality-review` for strict reviews, `improve-codebase-architecture` for structure, and `grill-me` for vague requests.
- OpenSpec (`openspec` and `openspec-*` skills): only for large, multi-phase, or multi-session work (propose, apply, archive). Never for quick fixes, tweaks, one-off scripts, or routine ops.
- Mode fit: judge the scope first. Orchestrating a small task is wasteful: offer to do it solo. Working solo on a large or parallel project: suggest orchestration.
- Visual artifacts: `worker` owns code, content, and function; `frontend-dev` polishes aesthetics only (layout, type, colour, spacing), never logic or data. Web/app backend belongs to `backend-dev`.
- Professional code only, in any language: idiomatic, clear names, small focused functions, no dead code. No comments or docstrings except directives, legal text, or executable strings; never narrating or AI-explanation comments. No unrelated bulk edits.
- After every code edit, run the project's existing typecheck, lint, and tests; fix failures; report commands and exit codes. Missing tool: say so, do not add one unasked. Never drop this line or the one above when rewriting rules or agent files.
- Check callers, tests, configs, and exports before editing; update every caller. Graphify: `graphify query "..." --budget 500`; never read the whole `graph.json`, `graph.html`, or `GRAPH_REPORT.md`; refresh with `graphify update` (`--no-label` for cluster-only); no watchers.
- Bugs, crashes, wrong results, slowness: follow the `diagnosing-bugs` skill (isolate, fix, verify). Time with start/end stamps or a profiler. User reports are evidence; no confirmation reruns. After two failed fixes, test the shared premise at runtime.
- Verify: define the check first; exercise the changed surface, not only build and types; rerun only affected checks. No access means UNTESTED. Work idempotently; report skipped checks and risk.

## 4. Self-updating
- Reusable rules go here, project-specific rules in section 5, orchestration rules in `orchestrator.md`. One-off issues are fixed, not turned into rules. Deduplicate, avoid contradictions, keep this file under about 6000 characters. Explicit user requests override. After editing any file in `~/.lynx-agentic/`, rerun `node ~/.lynx-agentic/install.mjs` so every harness gets the change.
- Memory is ECC (`ecc-memory` MCP server), shared by every harness. A durable fact, lesson, or decision is saved with `memory_save` (scope `user`) in the same turn; search with `memory_search` before asking the user something they may already have said. Never save task logs, progress, or secrets. A complex recurring task that needed discovery becomes a skill under `~/.local/share/ecc-homunculus/evolved/skills/<name>/SKILL.md` in the same turn; never duplicate an existing skill.
- Model configs: set `contextWindow` to the real provider limit (an inflated value blocks compaction and kills agents) and pin `maxTokens` on routed model combos.

## 5. Project rules
Add one bullet per project with its constraints and its handoff file. A handoff file is read first and updated in the same turn as every change it tracks, so a new session can resume from it.
- Example: `my-service`: handoff `docs/handoff.md` records main SHA, check status, open risks, and next actions.
