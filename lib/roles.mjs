import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

function parseFrontmatter(block) {
  const fields = {};
  for (const line of block.split(/\r?\n/)) {
    const match = line.match(/^([\w-]+):\s*(.*)$/);
    if (match) fields[match[1]] = match[2].trim();
  }
  return fields;
}

export function loadRoles(repo) {
  const subagentRules = readFileSync(path.join(repo, "core", "subagent-rules.md"), "utf8").trim();
  return readdirSync(path.join(repo, "roles"))
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const source = readFileSync(path.join(repo, "roles", file), "utf8");
      const fields = parseFrontmatter(source.match(FRONTMATTER)?.[1] ?? "");
      return {
        name: fields.name,
        description: fields.description,
        readonly: fields.readonly === "true",
        body: `${source.replace(FRONTMATTER, "").trim()}\n\n${subagentRules}\n`,
      };
    });
}
