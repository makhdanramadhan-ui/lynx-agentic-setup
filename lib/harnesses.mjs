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
};

const standardServer = ({ command, args, env }) => ({ command, args, ...(env ? { env } : {}) });
const opencodeServer = ({ command, args, env }) => ({ type: "local", command: [command, ...args], ...(env ? { environment: env } : {}), enabled: true });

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
};
