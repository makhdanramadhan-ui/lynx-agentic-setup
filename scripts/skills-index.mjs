import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const OUTPUT = process.env.SKILLS_INDEX ?? path.join(homedir(), ".omp", "agent", "skills-index.tsv");
const MAX_DESCRIPTION = 200;

const oneLine = (text) => text.replace(/\s+/g, " ").trim();

const summarize = (description) => {
  const text = oneLine(description ?? "");
  const sentence = text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
  return sentence.length > MAX_DESCRIPTION ? `${sentence.slice(0, MAX_DESCRIPTION - 1)}…` : sentence;
};

const { skills } = JSON.parse(execSync("omp skill list --json", { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

const rows = skills
  .map(({ name, description, filePath }) => [name, summarize(description), filePath].join("\t"))
  .sort((a, b) => a.localeCompare(b));

writeFileSync(OUTPUT, `${rows.join("\n")}\n`, "utf8");
console.log(`indexed ${rows.length} skills in ${OUTPUT}`);
