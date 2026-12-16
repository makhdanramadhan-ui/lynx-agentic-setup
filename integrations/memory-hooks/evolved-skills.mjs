import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const HOMUNCULUS = process.env.CLV2_HOMUNCULUS_DIR
	|| path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "ecc-homunculus");
export const EVOLVED_SKILLS = path.join(HOMUNCULUS, "evolved", "skills");

export function frontmatterBlocks(content) {
	return [...content.replace(/^\uFEFF/, "").matchAll(/^---\r?\n([\s\S]*?)\r?\n---/gm)].map(match => match[1]);
}

export function frontmatterValue(block, key) {
	const raw = block.match(new RegExp(`^${key}:\\s*(.+?)\\s*$`, "m"))?.[1];
	if (raw === undefined) return undefined;
	if (raw.startsWith('"')) {
		try {
			return JSON.parse(raw);
		} catch {
			return raw.slice(1, -1);
		}
	}
	return raw.replace(/^'(.*)'$/, "$1");
}

export function evolvedSkillsChanged(sinceMs, announced) {
	if (!fs.existsSync(EVOLVED_SKILLS)) return [];
	return fs.readdirSync(EVOLVED_SKILLS, { withFileTypes: true })
		.filter(entry => entry.isDirectory())
		.map(entry => {
			const file = path.join(EVOLVED_SKILLS, entry.name, "SKILL.md");
			if (!fs.existsSync(file)) return null;
			const mtimeMs = fs.statSync(file).mtimeMs;
			if (mtimeMs <= sinceMs || announced[entry.name] === mtimeMs) return null;
			const [block = ""] = frontmatterBlocks(fs.readFileSync(file, "utf8"));
			return { name: entry.name, description: frontmatterValue(block, "description") ?? "", file: file.replaceAll("\\", "/"), mtimeMs };
		})
		.filter(Boolean);
}

export function evolvedSkillsNotice(skills) {
	if (!skills.length) return "";
	return [
		"<ecc-new-skills>",
		"Skills learned by ECC after this session started; they are missing from the startup skill list. When one matches the task, read its SKILL.md before acting.",
		...skills.map(skill => `- ${skill.name}: ${skill.description} (${skill.file})`),
		"</ecc-new-skills>",
	].join("\n");
}
