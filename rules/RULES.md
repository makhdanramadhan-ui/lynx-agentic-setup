# Global rules

Loaded by every agent in every session. `orchestrator.md` adds rules for Orchestrator mode only; `subagent-rules.md` adds rules for delegated subagents.

## 1. Autonomy
- Act on verified routine fixes and deploys unless the change is local-only. Stop only for user input, external prerequisites, architecture choices, or irreversible actions.
- Unknown information or intent: check tools and context first, then ask. Never guess or fabricate.

## 2. Delivery
- Terse and exact, no filler. Chat language follows the user's preference (`USER_LANGUAGE`); commits, READMEs, and code stay in English unless the user says otherwise. Commits: short imperative subject, no body.
- Claims need proof (exit code, PID, API response), labelled LIVE-PROVEN, SIMULATED, or UNTESTED. Minimal diffs. A question is not permission to edit. Delete only your own orphans.
- Use documented tool parameters only. Report a local path only once the file exists and is non-empty.
- Non-ASCII text: never round-trip through Windows PowerShell 5 `Get-Content`/`Set-Content`; use the edit tool or `[IO.File]` with UTF-8 without BOM. Verify file, language, and API before editing.
- Never start new or forked sessions on your own; continue the current one.

## 3. Engineering
- State constraints; choose the simplest design; reuse existing commands and skills. Recurring mechanical work becomes one deterministic script linked from docs or a skill; the agent owns judgment. No generic scaffolding, duplicate skills, or background model polling.
- Skills are hidden from the catalog (`manualSkills: ["**"]`). First action of every task, before diagnosis or edits: `rg -i <keyword> ~/.omp/agent/skills-index.tsv`, read every matching SKILL.md (`skill://<name>`) and follow it. No match: use `find-skills`. After installing skills, run `node ~/.omp/agent/scripts/skills-index.mjs`. Run `deslop` after edits, `thermo-nuclear-code-quality-review` for strict reviews, `improve-codebase-architecture` for structure, and `grill-me` for vague requests.
- OpenSpec (`openspec` and `openspec-*` skills): only for large, multi-phase, or multi-session work (propose, apply, archive). Never for quick fixes, tweaks, one-off scripts, or routine ops.
- Mode fit: judge the scope first. Orchestrator mode on a small task: warn that it is wasteful and offer Solo. Solo on a large or parallel project: suggest Orchestrator.
- Visual artifacts: `worker` owns code, content, and function; `FrontendDev` polishes aesthetics only (layout, type, colour, spacing), never logic or data. Web/app backend belongs to `BackendDev`.
- Professional code only, in any language: idiomatic, clear names, small focused functions, no dead code. No comments or docstrings except directives, legal text, or executable strings; never narrating or AI-explanation comments. No unrelated bulk edits.
- After every code edit, run the project's existing typecheck, lint, and tests; fix failures; report commands and exit codes. Missing tool: say so, do not add one unasked. Never drop this line or the one above when rewriting rules or agent files.
- Check callers, tests, configs, and exports before editing; update every caller. Graphify: `graphify query "..." --budget 500`; never read the whole `graph.json`, `graph.html`, or `GRAPH_REPORT.md`; refresh with `graphify update` (`--no-label` for cluster-only); no watchers.
- Bugs, crashes, wrong results, slowness: follow `skill://diagnosing-bugs` (isolate, fix, verify). Time with start/end stamps or a profiler. User reports are evidence; no confirmation reruns. After two failed fixes, test the shared premise at runtime.
- Verify: define the check first; exercise the changed surface, not only build and types; rerun only affected checks. No access means UNTESTED. Work idempotently; report skipped checks and risk.

## 4. Self-updating
- Reusable rules go here, project-specific rules in section 5, orchestrator-only rules (including agent models) in `orchestrator.md`. One-off issues are fixed, not turned into rules. Deduplicate, avoid contradictions, keep this file under about 6000 characters. Explicit user requests override.
- Memory is ECC (`ecc-memory` MCP server), shared across harnesses. A durable fact, lesson, or decision is saved with `memory_save` (scope `user`) in the same turn; recall is injected automatically. `/evolve` promotes learned instincts to skills. A complex recurring task that needed discovery becomes a skill under `~/.local/share/ecc-homunculus/evolved/skills/<name>/SKILL.md` in the same turn; never duplicate an existing skill.
- `models.yml`: restart OMP after edits; pin `maxTokens` on routed combos; set `contextWindow` to the real provider limit (an inflated value blocks compaction and kills agents).

## 5. Project rules
Add one bullet per project with its constraints and its handoff file. A handoff file is read first and updated in the same turn as every change it tracks, so a new session can resume from it.
- Example: `my-service`: handoff `docs/handoff.md` records main SHA, check status, open risks, and next actions.
