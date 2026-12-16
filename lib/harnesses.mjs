const yaml = (value) => JSON.stringify(value);
const tomlString = (text) => `"""\n${text.replaceAll("\\", "\\\\").replaceAll('"""', '\\"\\"\\"')}"""`;

function yamlField(key, value) {
  if (Array.isArray(value)) return `${key}:\n${value.map((item) => `  - ${item}`).join("\n")}`;
  if (typeof value === "object") return `${key}:\n${Object.entries(value).map(([name, item]) => `  ${name}: ${item}`).join("\n")}`;
  return `${key}: ${value}`;
}

function markdownAgent(fields, body) {
  const lines = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => yamlField(key, value));
  return `---\n${lines.join("\n")}\n---\n\n${body}`;
}

const READONLY_TOOLS = {
  claude: "Read, Grep, Glob, WebFetch, WebSearch",
  omp: ["read", "grep", "glob", "find", "web_search"],
  copilot: ["read", "search"],
  kiro: ["read", "web"],
};

const DROID_EFFORTS = new Set(["low", "medium", "high"]);
const GOOSE_DIR = process.platform === "win32" ? "AppData/Roaming/Block/goose/config" : ".config/goose";

const standardServer = ({ command, args, env }) => ({ command, args, ...(env ? { env } : {}) });
const opencodeServer = ({ command, args, env }) => ({ type: "local", command: [command, ...args], ...(env ? { environment: env } : {}), enabled: true });
const copilotServer = (server) => ({ ...standardServer(server), tools: ["*"] });
const droidServer = (server) => ({ type: "stdio", ...standardServer(server) });
const gooseServer = ({ command, args, env }, name) => ({ name, type: "stdio", cmd: command, args, envs: env ?? {}, enabled: true, timeout: 300 });

const cliEnvFlags = (env, flag) => Object.entries(env ?? {}).flatMap(([key, value]) => [flag, `${key}=${value}`]);

export const HARNESSES = {
  claude: {
    label: "Claude Code",
    home: ".claude",
    cli: "claude",
    rules: ".claude/CLAUDE.md",
    agentsDir: ".claude/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model }) =>
      markdownAgent({ name: role.name, description: yaml(role.description), model, tools: role.readonly ? READONLY_TOOLS.claude : undefined }, role.body),
    mcp: { kind: "cli", args: (name, server) => ["mcp", "add", "-s", "user", name, ...(server.env ? ["-e", ...Object.entries(server.env).map(([k, v]) => `${k}=${v}`)] : []), "--", server.command, ...server.args] },
    skillsAgent: "claude-code",
    eccTarget: "claude",
  },
  codex: {
    label: "Codex",
    home: ".codex",
    cli: "codex",
    rules: ".codex/AGENTS.md",
    agentsDir: ".codex/agents",
    agentFile: (role) => `${role.name}.toml`,
    renderAgent: (role, { model, effort }) =>
      [
        `name = ${yaml(role.name)}`,
        `description = ${yaml(role.description)}`,
        model ? `model = ${yaml(model)}` : null,
        effort ? `model_reasoning_effort = ${yaml(effort)}` : null,
        role.readonly ? `sandbox_mode = "read-only"` : null,
        `developer_instructions = ${tomlString(role.body)}`,
        "",
      ]
        .filter((line) => line !== null)
        .join("\n"),
    mcp: { kind: "cli", args: (name, server) => ["mcp", "add", name, ...cliEnvFlags(server.env, "--env"), "--", server.command, ...server.args] },
    skillsAgent: "codex",
    eccTarget: "codex",
  },
  gemini: {
    label: "Gemini CLI",
    home: ".gemini",
    cli: "gemini",
    rules: ".gemini/GEMINI.md",
    agentsDir: ".gemini/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model }) => markdownAgent({ name: role.name, description: yaml(role.description), kind: "local", model }, role.body),
    mcp: { kind: "json", file: ".gemini/settings.json", key: "mcpServers", shape: standardServer },
    skillsAgent: "gemini-cli",
  },
  antigravity: {
    label: "Antigravity",
    home: ".gemini",
    cli: "agy",
    rules: ".gemini/GEMINI.md",
    agentsDir: ".gemini/config/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model }) => markdownAgent({ name: role.name, description: yaml(role.description), model }, role.body),
    mcp: { kind: "json", file: ".gemini/config/mcp_config.json", key: "mcpServers", shape: standardServer },
    skillsAgent: "antigravity",
    eccTarget: "antigravity-home",
  },
  opencode: {
    label: "OpenCode",
    home: ".config/opencode",
    cli: "opencode",
    rules: ".config/opencode/AGENTS.md",
    agentsDir: ".config/opencode/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model }) =>
      markdownAgent({ description: yaml(role.description), mode: "all", model, tools: role.readonly ? { write: false, edit: false } : undefined }, role.body),
    mcp: { kind: "json", file: ".config/opencode/opencode.json", key: "mcp", shape: opencodeServer },
    skillsAgent: "opencode",
    eccTarget: "opencode",
  },
  cursor: {
    label: "Cursor",
    home: ".cursor",
    cli: "cursor-agent",
    rules: null,
    agentsDir: ".cursor/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model }) =>
      markdownAgent({ name: role.name, description: yaml(role.description), model: model ?? "inherit", readonly: role.readonly ? "true" : undefined }, role.body),
    mcp: { kind: "json", file: ".cursor/mcp.json", key: "mcpServers", shape: standardServer },
    skillsAgent: "cursor",
  },
  qwen: {
    label: "Qwen Code",
    home: ".qwen",
    cli: "qwen",
    rules: ".qwen/QWEN.md",
    agentsDir: ".qwen/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role) => markdownAgent({ name: role.name, description: yaml(role.description) }, role.body),
    mcp: { kind: "json", file: ".qwen/settings.json", key: "mcpServers", shape: standardServer },
    skillsAgent: "qwen-code",
    eccTarget: "qwen",
  },
  omp: {
    label: "Oh My Pi",
    home: ".omp",
    cli: "omp",
    rules: ".omp/agent/RULES.md",
    rulesWithoutOrchestrator: true,
    agentsDir: ".omp/agent/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model, effort }) =>
      markdownAgent(
        { name: role.name, description: yaml(role.description), model, "thinking-level": effort, spawns: "[]", tools: role.readonly ? READONLY_TOOLS.omp : undefined },
        role.body,
      ),
    mcp: { kind: "json", file: ".omp/agent/mcp.json", key: "mcpServers", shape: standardServer },
    skillsAgent: null,
  },
  pi: {
    label: "Pi",
    home: ".pi",
    cli: "pi",
    rules: ".pi/agent/AGENTS.md",
    agentsDir: null,
    mcp: { kind: "json", file: ".pi/agent/mcp.json", key: "mcpServers", shape: standardServer },
    skillsAgent: "pi",
  },
  hermes: {
    label: "Hermes Agent",
    home: ".hermes",
    cli: "hermes",
    rules: ".hermes/SOUL.md",
    agentsDir: null,
    mcp: { kind: "yaml", file: ".hermes/config.yaml", key: "mcp_servers", shape: standardServer },
    skillsAgent: "hermes-agent",
    eccTarget: "hermes",
  },
  openclaw: {
    label: "OpenClaw",
    home: ".openclaw",
    cli: "openclaw",
    rules: ".openclaw/workspace/AGENTS.md",
    agentsDir: null,
    mcp: { kind: "cli", args: (name, server) => ["mcp", "set", name, JSON.stringify(standardServer(server))] },
    skillsAgent: "openclaw",
    eccTarget: "openclaw",
  },
  copilot: {
    label: "GitHub Copilot CLI",
    home: ".copilot",
    cli: "copilot",
    rules: ".copilot/copilot-instructions.md",
    agentsDir: ".copilot/agents",
    agentFile: (role) => `${role.name}.agent.md`,
    renderAgent: (role, { model }) =>
      markdownAgent({ name: role.name, description: yaml(role.description), model, tools: role.readonly ? READONLY_TOOLS.copilot : undefined }, role.body),
    mcp: { kind: "json", file: ".copilot/mcp-config.json", key: "mcpServers", shape: copilotServer },
    skillsAgent: "github-copilot",
  },
  amp: {
    label: "Amp",
    home: ".config/amp",
    cli: "amp",
    rules: ".config/amp/AGENTS.md",
    agentsDir: null,
    mcp: { kind: "json", file: ".config/amp/settings.json", key: "amp.mcpServers", shape: standardServer },
    skillsAgent: "amp",
  },
  kiro: {
    label: "Kiro CLI",
    home: ".kiro",
    cli: "kiro-cli",
    rules: ".kiro/steering/lynx-agentic.md",
    agentsDir: ".kiro/agents",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model }) =>
      markdownAgent({ name: role.name, description: yaml(role.description), model, tools: role.readonly ? READONLY_TOOLS.kiro : yaml(["*"]), includeMcpJson: true }, role.body),
    mcp: { kind: "json", file: ".kiro/settings/mcp.json", key: "mcpServers", shape: standardServer },
    skillsAgent: "kiro-cli",
  },
  droid: {
    label: "Factory Droid",
    home: ".factory",
    cli: "droid",
    rules: ".factory/AGENTS.md",
    agentsDir: ".factory/droids",
    agentFile: (role) => `${role.name}.md`,
    renderAgent: (role, { model, effort }) =>
      markdownAgent(
        {
          name: role.name,
          description: yaml(role.description),
          model: model ?? "inherit",
          reasoningEffort: DROID_EFFORTS.has(effort) ? effort : undefined,
          tools: role.readonly ? "read-only" : undefined,
        },
        role.body,
      ),
    mcp: { kind: "json", file: ".factory/mcp.json", key: "mcpServers", shape: droidServer },
    skillsAgent: "droid",
  },
  goose: {
    label: "Goose",
    home: GOOSE_DIR,
    cli: "goose",
    rules: `${GOOSE_DIR}/.goosehints`,
    agentsDir: null,
    mcp: { kind: "yaml", file: `${GOOSE_DIR}/config.yaml`, key: "extensions", shape: gooseServer },
    skillsAgent: "goose",
  },
};
