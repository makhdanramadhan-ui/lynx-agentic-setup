# LyNx Agentic Setup

One agent setup that works in any coding harness: the same global rules, the same five role agents, the same shared memory, the same MCP tools, and the same 300+ skills. It supports 16 harnesses (Claude Code, Codex, Gemini CLI, Antigravity, OpenCode, Cursor, Qwen Code, Oh My Pi, GitHub Copilot CLI, Kiro CLI, Factory Droid, Pi, Hermes Agent, OpenClaw, Amp, and Goose), and you choose which ones get it. Any installed harness can lead, and any installed harness can run a subagent for another one.

The source of truth lives in plain Markdown and one JSON file. The installer renders it into each harness's native format, so nothing is maintained twice.

Personal memory, project-specific rules, credentials, machine paths, and session history are deliberately excluded.

## My daily setup

This is how I run it every day. You can pick any other combination.

- **Main harness:** [Oh My Pi](https://github.com/can1357/oh-my-pi) (`--harness omp`).
- **Orchestrator:** Claude Opus 5.5 at medium effort. It plans, delegates, reviews, and verifies, and does little implementation itself.
- **Subagents:** the five roles run as Gemini models on Antigravity through T3 Code (`dispatch.mjs --runtime t3`). Each task becomes a visible T3 Code thread, rotating across Antigravity accounts, with a stall watchdog.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/daily-setup-dark.svg">
  <img alt="My daily setup: an OMP orchestrator on Claude Opus 5.5 hands each role to a Gemini subagent on Antigravity through T3 Code" src="docs/daily-setup-light.svg" width="100%">
</picture>

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/how-it-works-dark.svg">
  <img alt="How it works: one source of truth, rendered by install.mjs into the harnesses you pick, sharing memory, skills, and dispatch" src="docs/how-it-works-light.svg" width="100%">
</picture>

1. **Rules.** `core/AGENTS.md` (global rules) and `core/orchestrator.md` (how to lead a team) are written into each harness's global instruction file inside a managed block, so your own content in that file is kept.
2. **Role agents.** `worker`, `backend-dev`, `frontend-dev`, `researcher`, and `writer` are rendered as native subagents for every installed harness that supports named custom subagents, each with `core/subagent-rules.md` appended. Harnesses without them (Pi, Hermes Agent, OpenClaw, Amp, Goose) reach the same roles through dispatch.
3. **Cross-harness dispatch.** `bin/dispatch.mjs` runs a role headlessly on another harness, for example a Claude Code session handing a task to Antigravity or Codex. When a runtime fails with a quota, rate-limit, or login error, the next runtime in the chain takes over.
4. **Memory.** The `ecc-memory` MCP server is registered in every installed harness, so a fact saved in one is found in all the others. On OMP and Antigravity, hooks also inject relevant memories and matching skills into each prompt and grow new skills from repeated work.
5. **Skills.** Every skill in `skills/manifest.tsv` is installed for each selected harness through the [`skills`](https://skills.sh) CLI, and `bin/skills-index.mjs` builds one searchable index across all skill folders.

## Supported harnesses

| Harness | `--harness` | Global rules | Role agents | MCP servers |
|---|---|---|---|---|
| Claude Code | `claude` | `~/.claude/CLAUDE.md` | `~/.claude/agents/` | `claude mcp add -s user` |
| Codex | `codex` | `~/.codex/AGENTS.md` | `~/.codex/agents/*.toml` | `codex mcp add` |
| Gemini CLI | `gemini` | `~/.gemini/GEMINI.md` | `~/.gemini/agents/` | `~/.gemini/settings.json` |
| Antigravity | `antigravity` | `~/.gemini/GEMINI.md` | `~/.gemini/config/agents/` | `~/.gemini/config/mcp_config.json` |
| OpenCode | `opencode` | `~/.config/opencode/AGENTS.md` | `~/.config/opencode/agents/` | `~/.config/opencode/opencode.json` |
| Cursor | `cursor` | User Rules in settings | `~/.cursor/agents/` | `~/.cursor/mcp.json` |
| Qwen Code | `qwen` | `~/.qwen/QWEN.md` | `~/.qwen/agents/` | `~/.qwen/settings.json` |
| Oh My Pi | `omp` | `~/.omp/agent/RULES.md` | `~/.omp/agent/agents/` | `~/.omp/agent/mcp.json` |
| GitHub Copilot CLI | `copilot` | `~/.copilot/copilot-instructions.md` | `~/.copilot/agents/*.agent.md` | `~/.copilot/mcp-config.json` |
| Kiro CLI | `kiro` | `~/.kiro/steering/lynx-agentic.md` | `~/.kiro/agents/` | `~/.kiro/settings/mcp.json` |
| Factory Droid | `droid` | `~/.factory/AGENTS.md` | `~/.factory/droids/` | `~/.factory/mcp.json` |
| Pi | `pi` | `~/.pi/agent/AGENTS.md` | via dispatch | `~/.pi/agent/mcp.json` |
| Hermes Agent | `hermes` | `~/.hermes/SOUL.md` | via dispatch | `~/.hermes/config.yaml` (`mcp_servers`) |
| OpenClaw | `openclaw` | `~/.openclaw/workspace/AGENTS.md` | via dispatch | `openclaw mcp set` |
| Amp | `amp` | `~/.config/amp/AGENTS.md` | via dispatch | `~/.config/amp/settings.json` (`amp.mcpServers`) |
| Goose | `goose` | `~/.config/goose/.goosehints` | via dispatch | `~/.config/goose/config.yaml` (`extensions`) |

On Windows, Goose uses `%APPDATA%\Block\goose\config\` instead of `~/.config/goose/`. YAML configs are merged line by line: missing entries are added under the key, and other content is left as it is.

Oh My Pi also gets the mode switch (`Alt+Shift+P` cycles default, plan, and orchestrator) and the memory bridge from `integrations/omp`. Antigravity also gets the memory hooks from `integrations/memory-hooks`.

## Roles

| Role | Owns | Access |
|---|---|---|
| `worker` | Scripts, bots, servers, ops, debugging, refactors; the default for everything else | Full |
| `backend-dev` | Web/app database schema, migrations, backend logic, APIs | Full |
| `frontend-dev` | Visual finishing of working UIs, demo videos, portfolio layout | Full |
| `researcher` | Code exploration, documentation research, verified references | Read-only |
| `writer` | `.docx`, `.xlsx`, `.pptx` deliverables | Full |

## Install

Requirements: Node.js 22 or newer, Git, and at least one supported harness.

```bash
git clone https://github.com/makhdanramadhan-ui/lynx-agentic-setup.git ~/.lynx-agentic
cd ~/.lynx-agentic
node install.mjs                       # asks which harnesses to set up
node install.mjs --harness omp,claude  # or name them directly
```

Run without `--harness`, the installer lists every supported harness, marks the ones it finds on the machine, and installs only the ones you pick. Nothing is installed into a harness you did not choose. To add another harness later, run it again with that harness; earlier choices are kept in `~/.lynx-agentic/installed.json`.

| Flag | Effect |
|---|---|
| `--harness <list>` | Comma-separated names or list numbers, for example `omp,antigravity` or `1,4`; required when the installer cannot ask (no terminal) |
| `--dry-run` | Print every action without changing anything |
| `--skip-skills` | Skip skill installation |
| `--skip-ecc` | Skip the ECC clone, memory patch, and OMP plugin |
| `--ecc-profile <name>` | Also run ECC's own installer (hooks, commands) for each selected harness, for example `core` |
| `--ecc-root <dir>` | Use an existing ECC checkout instead of `~/ECC` |
| `--home <dir>` | Install into another home directory, for example a test profile |

The installer is idempotent. Every file it changes is backed up first to `~/.lynx-agentic/backups/<timestamp>/`. Rules go inside a `<!-- lynx-agentic:begin -->` block, and MCP entries are merged into existing configs without touching other servers. A config file that is not plain JSON (for example JSONC with comments) is skipped with a message.

To change anything, edit the files in `~/.lynx-agentic` and run `node install.mjs` again.

## Cross-harness dispatch

```bash
node ~/.lynx-agentic/bin/dispatch.mjs <role> <project-dir> <task-file> [--runtime <name>] [--model <id>]
```

| Runtime | Command it runs |
|---|---|
| `claude` | `claude -p --agent <role> --permission-mode acceptEdits` |
| `codex` | `codex exec -C <dir> -s workspace-write` (`read-only` for `researcher`) |
| `antigravity` | `agy --agent <role> --mode accept-edits -p` |
| `opencode` | `opencode run --agent <role>` |
| `gemini` | `gemini --yolo -p` |
| `qwen` | `qwen --yolo -p` |
| `omp` | `omp -p --append-system-prompt <role file>` |
| `pi` | `pi -p --no-session` (read-only tools for `researcher`) |
| `hermes` | `hermes chat --oneshot --quiet --yolo -q` |
| `openclaw` | `openclaw agent exec --cwd <dir>` |
| `copilot` | `copilot -p -s --agent <role> --allow-all-tools --no-ask-user` |
| `amp` | `amp -x` |
| `kiro` | `kiro-cli chat --no-interactive --trust-all-tools --agent <role>` |
| `droid` | `droid exec --cwd <dir> --auto medium` (read-only for `researcher`) |
| `goose` | `goose run --no-session --quiet -t` |
| `t3` | `integrations/t3/t3-dispatch.mjs`: a visible T3 Code thread with Antigravity account rotation and a stall watchdog |

Only harnesses you installed can run a role (plus `t3`, which needs no native agents). Without `--runtime`, the chain in `lynx.config.json` (`dispatch.runtimes`, or `roles.<role>.runtimes`) is tried in order, skipping harnesses you did not install. The subagent's reply streams to stdout, so an orchestrator can run several dispatch jobs in parallel as background commands.

## Configuration

`lynx.config.json` holds everything that differs between machines:

| Key | Purpose |
|---|---|
| `dispatch.runtimes`, `dispatch.timeoutMinutes` | Default runtime chain and per-run timeout |
| `roles.<role>.effort`, `roles.<role>.runtimes` | Reasoning effort and an optional per-role runtime chain |
| `models.<harness>.<role>` | Model per harness and role; `*` sets a harness-wide default. Unset means the harness's own default (`inherit`) |
| `mcpServers` | MCP servers registered in every installed harness; `{{ECC_ROOT}}` and `{{HARNESS}}` are filled in per harness |

Environment variables: `ECC_ROOT` (default `~/ECC`), `LYNX_AGENTIC_HOME` (default `~/.lynx-agentic`), `ECC_OBSERVER_MODEL` (model the skill-evolution observer uses through `omp`), `ECC_BASH` (Git Bash path for ECC shell hooks on Windows), `T3_PRO_INSTANCES` and `T3_STALL_MINUTES` (T3 runtime), `OFFICE_AUTHOR` (author metadata the `writer` sets).

## Repository layout

| Path | Contents |
|---|---|
| `core/` | Global rules, orchestration rules, shared subagent rules |
| `roles/` | The five role agents in a harness-neutral format |
| `lib/` | Role loader and one adapter per harness |
| `bin/dispatch.mjs` | Cross-harness subagent runner with fallback |
| `bin/skills-index.mjs` | Builds `~/.lynx-agentic/skills-index.tsv` from every skill folder |
| `integrations/memory-hooks/` | Memory recall, skill hints, and the skill-evolution observer, plus the ECC memory patch |
| `integrations/omp/` | Mode switch, ECC bridge, themes, and example config for Oh My Pi |
| `integrations/t3/` | T3 Code runtime: dispatch, steer, thread ledger, cleanup |
| `guides/small-models/` | Step-by-step harness guide for small local models |
| `skills/` | Skill manifest, installer, and vendored MIT skills |

## Plugins and MCP servers

| Component | Source | Role |
|---|---|---|
| ECC | [affaan-m/ECC](https://github.com/affaan-m/ECC) | Memory vault and MCP server, continuous learning, optional hooks and commands for every harness |
| `ecc-memory` MCP | `scripts/memory-mcp.mjs` in the ECC clone | `memory_save`, `memory_search`, `memory_read`, shared by all harnesses |
| `sculta` MCP | [`sculta-3d`](https://github.com/wrong-nebula/sculta) | Headless 3D modelling and CAD export |

## Skills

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

## Privacy

This repository contains configuration, not data. It does not include the ECC memory vault, harness memories, sessions, transcripts, prompt history, evolved skills (they are generated from your own sessions), project-specific rules, server inventories, API keys, tokens, router endpoints, or machine-specific paths. A fresh install starts with an empty memory vault.

## License

MIT for the files authored in this repository. Vendored skills keep their own licenses. Skills installed from the manifest are governed by their upstream repositories.
