# LyNx Agentic Setup

The agent configuration I use every day: global rules, an orchestrator that delegates to role-specific subagents, a shared long-term memory layer, MCP tools, and a curated set of about 300 skills. It runs on [Oh My Pi (OMP)](https://github.com/can1357/oh-my-pi) as the primary harness, with [T3 Code](https://github.com/pingdotgg/t3code) and Google Antigravity (Gemini) threads as the subagent runtime.

Everything here is generic and reusable. Personal memory, project-specific rules, credentials, machine paths, and session history are deliberately excluded.

## How it works

```mermaid
flowchart LR
  U[User] --> O[OMP session<br/>default / plan / orchestrator]
  O -- Alt+Shift+P --> M[modes.ts<br/>mode switch + spawn guard]
  O -- t3-dispatch.mjs --> T3[T3 Code threads<br/>Gemini via Antigravity]
  T3 --> W[worker]
  T3 --> B[BackendDev]
  T3 --> F[FrontendDev]
  T3 --> R[researcher]
  T3 --> WR[writer]
  O -. all accounts exhausted .-> L[worker-luna<br/>OMP fallback]
  O <--> E[ecc-bridge.ts<br/>hooks, recall, skill hints]
  T3 <--> H[antigravity-hook.mjs]
  E --> MEM[(ECC memory vault)]
  H --> MEM
  O --> MCP[MCP: ecc-memory, sculta]
```

1. **Default mode** works solo. **Orchestrator mode** (Alt+Shift+P, red status label) loads `orchestrator.md` and turns the session into a dispatcher: it writes a task file, starts one T3 thread per role, watches for stalls, audits the result, and cleans up the threads it created.
2. **Subagents** run as Gemini threads in T3 Code. Each thread receives its role file plus `GEMINI.md` (the global rules mirrored by `sync-gemini-rules.ps1`) and `subagent-rules.md`. If every Antigravity account hits its quota, the same task file runs on the OMP `worker-luna` agent.
3. **Memory** is shared across harnesses through the ECC memory MCP server. Hooks inject relevant memories (`<ecc-memory-recall>`) and the three best-matching skills (`<ecc-skill-hints>`) into each prompt, and an observer turns repeated patterns into evolved skills.
4. **Skills** are hidden from the model catalog and looked up on demand through a TSV index, which keeps the system prompt small while 300+ skills stay available.

## Repository layout

| Path | Installed to | Purpose |
|---|---|---|
| `rules/RULES.md` | `~/.omp/agent/RULES.md` | Global rules for every agent: autonomy, delivery, engineering, self-updating memory |
| `rules/orchestrator.md` | `~/.omp/agent/orchestrator.md` | Orchestrator-only rules: delegation, dispatch, stall watchdog, audit, circuit breaker |
| `rules/subagent-rules.md` | `~/.omp/agent/subagent-rules.md` | Rules for delegated subagents: efficiency, skills, memory, anti-slop, reporting |
| `agents/` | `~/.omp/agent/agents/` | Role prompts: `worker`, `BackendDev`, `FrontendDev`, `researcher`, `writer`, `worker-luna` |
| `extensions/modes.ts` | `~/.omp/agent/extensions/` | Mode cycle (default, plan, orchestrator), red theme, subagent spawn guard |
| `extensions/ecc-bridge.ts` | `~/.omp/agent/extensions/` | Runs ECC hooks inside OMP, injects memory recall and skill hints, feeds the observer |
| `ecc/` | `~/.omp/agent/ecc/` | Shared hook runtime for OMP and Antigravity, memory recall, skill hints, skill evolution |
| `ecc/ecc-memory-harness.patch` | applied to the ECC clone | Adds a `harness` field to observations and honours the memory search limit |
| `scripts/` | `~/.omp/agent/scripts/` | T3 dispatch, steer, thread ledger and cleanup, OMP dispatch, skills index, Gemini rules sync |
| `themes/` | `~/.omp/agent/themes/` | `opencode-dark` and the red-accent orchestrator variant |
| `qwen/` | `~/.omp/agent/qwen/` | Harness guide for small local models: workflow, verification, safety, anti-slop |
| `omp/` | `~/.omp/agent/` (only if absent) | `config.yml`, `mcp.json`, and an example `models.yml` |
| `antigravity/` | `~/.gemini/config/` (only if absent) | ECC hooks and MCP servers for Antigravity |
| `skills/manifest.tsv` | `~/.agents/skills/` | Every skill in the setup with its public source |
| `skills/vendored/` | `~/.agents/skills/` | MIT-licensed skills copied verbatim (`caveman`, `hallmark`) |

## Agents

| Agent | Runtime model | Scope |
|---|---|---|
| `worker` | Gemini 4 Hydrogen, medium | Scripts, bots, servers, ops, debugging, refactors |
| `BackendDev` | Gemini 4 Hydrogen, medium | Database schema, migrations, backend logic, APIs |
| `FrontendDev` | Gemini 4 Neon, medium | Visual finishing of working UIs, demo videos, portfolio layout |
| `researcher` | Gemini 4 Hydrogen, medium | Read-only code exploration and verified references |
| `writer` | Gemini 4 Neon, medium | `.docx`, `.xlsx`, `.pptx` deliverables only |
| `worker-luna` | GPT-6 Luna, xhigh (OMP) | Last-resort fallback for any role |

The role-to-model mapping lives in `scripts/t3-dispatch.mjs`. The `model:` line in each role file only applies when the role runs as a native OMP agent.

## Plugins and MCP servers

| Component | Source | Role |
|---|---|---|
| ECC (`ecc-universal`) | [affaan-m/ECC](https://github.com/affaan-m/ECC) | Hooks, commands, 300+ skills, continuous learning, memory vault |
| `ecc-memory` MCP | `scripts/memory-mcp.mjs` in the ECC clone | Durable memory shared by OMP and Antigravity (`memory_save`, `memory_search`, `memory_read`) |
| `sculta` MCP | [`sculta-3d`](https://github.com/wrong-nebula/sculta) on npm | Headless 3D modelling and CAD export |

## Requirements

- Node.js 22 or newer and Git
- [Oh My Pi](https://github.com/can1357/oh-my-pi) (`omp`)
- Optional for Orchestrator mode: T3 Code with the `t3` CLI and at least one Antigravity provider instance
- Windows is the primary target (`sync-gemini-rules.ps1`, `t3-steer.mjs`); the OMP parts also run on macOS and Linux

## Install

```bash
git clone https://github.com/makhdanramadhan-ui/lynx-agentic-setup.git
cd lynx-agentic-setup
node install.mjs --dry-run   # print every action without changing anything
node install.mjs
```

The installer:

1. Copies rules, agents, extensions, hook runtime, scripts, themes, and the small-model harness into `~/.omp/agent`. Any file it replaces is backed up first to `~/.omp/agent/backups/lynx-agentic-<timestamp>/`.
2. Writes `config.yml`, `mcp.json`, and the Antigravity `hooks.json` and `mcp_config.json` only when they do not exist yet. Existing files are kept; compare them with the templates in `omp/` and `antigravity/`.
3. Clones ECC to `~/ECC` (override with `--ecc-root` or `ECC_ROOT`), applies the memory patch, and installs the `ecc-universal` OMP plugin.
4. Installs every skill in `skills/manifest.tsv` through the [`skills`](https://skills.sh) CLI and copies the vendored skills.
5. Rebuilds the skills index at `~/.omp/agent/skills-index.tsv`.

| Flag | Effect |
|---|---|
| `--dry-run` | Print actions only |
| `--skip-skills` | Skip skill installation |
| `--skip-ecc` | Skip the ECC clone, patch, and plugin |
| `--ecc-root <dir>` | Use an existing ECC checkout |
| `--home <dir>` | Install into another home directory, for example a test profile |

Install a single skill source later with `node skills/install-skills.mjs --source mattpocock/skills`.

After editing any rule or role file, mirror the changes to Antigravity:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ~/.omp/agent/scripts/sync-gemini-rules.ps1
```

## Configuration

| Variable | Default | Used by |
|---|---|---|
| `ECC_ROOT` | `~/ECC` | Hook runner, observer, memory recall |
| `ECC_SKILLS_INDEX`, `SKILLS_INDEX` | `~/.omp/agent/skills-index.tsv` | Skill hints and the index builder |
| `ECC_OBSERVER_MODEL` | `anthropic/claude-haiku-5-5` | Observer that evolves skills from sessions |
| `ECC_BASH` | `C:/Program Files/Git/bin/bash.exe` | ECC shell hooks on Windows |
| `T3_PRO_INSTANCES` | `antigravity` | Comma-separated Antigravity instances allowed to run every role |
| `T3_STALL_MINUTES` | `10` | Idle time before the dispatcher prints `STALL` |
| `T3CODE_HOME`, `T3CODE_APP_DIR` | `~/.t3`, `%LOCALAPPDATA%/Programs/t3code` | T3 Code data and install location |
| `T3_THREAD_LEDGER`, `T3_CLI_CACHE` | `~/.cache/t3-dispatch/threads.jsonl`, `~/.cache/t3-cli` | Thread ledger for cleanup, patched CLI cache |
| `OMP_DISPATCH_ROOT` | `~/.cache/omp-dispatch` | Session ledger for `omp-dispatch.mjs` |
| `USER_LANGUAGE` | not set | Language the rules use for chat replies |
| `OFFICE_AUTHOR` | not set | Author metadata the `writer` sets on Office files |

`omp/models.example.yml` shows how to register an OpenAI-compatible router. Keep API keys in environment variables, never in the file.

## Privacy

This repository contains configuration, not data. It does not include:

- the ECC memory vault (`~/.ecc/memory`), OMP memories, sessions, transcripts, or prompt history
- evolved skills, which are generated from personal sessions and are recreated locally by the observer
- project-specific rules, handoff files, server inventories, or deployment scripts for personal services
- API keys, tokens, router endpoints, or machine-specific paths

A fresh install starts with an empty memory vault that fills from your own sessions.

## Skills

`skills/manifest.tsv` lists every skill in the setup and where it comes from:

| Source | Skills |
|---|---|
| [K-Dense-AI/scientific-agent-skills](https://github.com/K-Dense-AI/scientific-agent-skills) | 177 |
| [mattpocock/skills](https://github.com/mattpocock/skills) | 37 |
| [jakubkrehel/skills](https://github.com/jakubkrehel/skills) | 16 |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | 16 |
| [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | 7 |
| Other public repositories | 11 |
| Vendored in this repository (MIT) | 2 |
| No public source recorded (listed, not installed) | 41 |

ECC ships its own skill set through the `ecc-universal` plugin.

## License

MIT for the files authored in this repository. Vendored skills keep their own licenses (`skills/vendored/*/LICENSE` or the license field in their `SKILL.md`). Skills installed from the manifest are governed by their upstream repositories.
