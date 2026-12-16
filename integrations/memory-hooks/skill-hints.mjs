import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tokens } from "./vault-recall.mjs";

const INDEX_PATH = process.env.ECC_SKILLS_INDEX || path.join(process.env.LYNX_AGENTIC_HOME || path.join(os.homedir(), ".lynx-agentic"), "skills-index.tsv");
const MAX_RESULTS = 3;
const MAX_SUMMARY = 120;
const MIN_SCORE = 5.0;
const TOP_SCORE_RATIO = 0.68;

const STOPWORDS = new Set([
	"the", "and", "for", "with", "this", "that", "from", "use", "when", "you", "your",
	"are", "can", "will", "not", "but", "into", "onto", "about", "how", "why", "what",
	"which", "where", "who", "all", "any", "one", "two", "new", "has", "have", "was",
	"tolong", "untuk", "yang", "dan", "ini", "itu", "bisa", "ada", "dari", "nya", "buat",
	"apa", "halo", "kabar", "oke", "makasih", "gw", "gue", "lu", "aja", "dong", "sih", "deh",
	"gimana", "kenapa", "mau", "udah", "sudah", "biar", "juga", "kan", "terus", "gak", "ga",
]);

const GENERIC_TERMS = new Set([
	"fix", "debug", "debugging", "review", "sync", "start", "bot", "agent", "run",
	"file", "code", "build", "type", "error", "fails", "fail", "video", "check",
	"test", "tests", "app", "data", "script", "skrip", "deploy",
]);

const TRIGGER_PREFIX = /^(use when|use for|use only when|use this)\b/i;

let cache = { mtimeMs: -1, rows: [], df: new Map() };

function stem(term, isQuery) {
	if (isQuery && (term === "debug" || term === "debugging")) return "diagnos";
	if (term === "diagnosing" || term === "diagnosis") return "diagnos";
	if (term.startsWith("scrap")) return "scrap";
	if (term.startsWith("migrat")) return "migrat";
	return term.replace(/\.js$/, "js");
}

function extractTerms(text, isQuery = false) {
	const out = new Set();
	for (const raw of tokens(text)) {
		const norm = raw.replace(/\.js$/, "js");
		for (const part of norm.split(/[-_./]+/)) {
			if (part.length < 3 || STOPWORDS.has(part)) continue;
			out.add(part);
			const s = stem(part, isQuery);
			if (s.length >= 3 && !STOPWORDS.has(s)) out.add(s);
		}
	}
	return out;
}

function splitSummary(summary) {
	const clean = String(summary || "").replace(/\s+/g, " ").trim();
	const firstSentence = clean.split(/[.;—]/)[0] || "";
	if (TRIGGER_PREFIX.test(firstSentence)) {
		return { trigger: firstSentence, rest: clean.slice(firstSentence.length) };
	}
	return { trigger: "", rest: clean };
}

function loadIndex() {
	try {
		const stat = fs.statSync(INDEX_PATH);
		if (stat.mtimeMs === cache.mtimeMs) return cache;
		const raw = fs.readFileSync(INDEX_PATH, "utf8");
		const rows = [];
		const df = new Map();
		for (const line of raw.split(/\r?\n/)) {
			if (!line) continue;
			const parts = line.split("\t");
			if (parts.length < 3) continue;
			const [name, summary, skillPath] = parts;
			if (!name || !skillPath) continue;
			const nameTerms = extractTerms(name);
			const { trigger, rest } = splitSummary(summary);
			const triggerTerms = extractTerms(trigger);
			const summaryTerms = extractTerms(rest);
			const allTerms = new Set([...nameTerms, ...triggerTerms, ...summaryTerms]);
			for (const term of allTerms) df.set(term, (df.get(term) ?? 0) + 1);
			rows.push({
				name,
				summary,
				skillPath,
				nameWords: name.split(/[-_/]+/).length,
				nameTerms,
				triggerTerms,
				summaryTerms,
			});
		}
		cache = { mtimeMs: stat.mtimeMs, rows, df };
		return cache;
	} catch {
		return null;
	}
}

function truncateSummary(summary) {
	const clean = String(summary || "").replace(/\s+/g, " ").trim();
	if (clean.length <= MAX_SUMMARY) return clean;
	return `${clean.slice(0, MAX_SUMMARY - 1)}…`;
}

export function skillHints(text) {
	const queryTerms = [...extractTerms(String(text || "").slice(0, 2000), true)];
	if (!queryTerms.length) return "";
	const index = loadIndex();
	if (!index || !index.rows.length) return "";
	const total = index.rows.length;
	const weight = term => Math.log((total + 1) / ((index.df.get(term) ?? 0) + 1));

	const scored = [];
	for (const row of index.rows) {
		let score = 0;
		let matched = 0;
		let nameHits = 0;
		let maxSpecificIdf = 0;
		for (const term of queryTerms) {
			const inName = row.nameTerms.has(term);
			const inTrigger = row.triggerTerms.has(term);
			const inSummary = row.summaryTerms.has(term);
			if (!inName && !inTrigger && !inSummary) continue;
			matched++;
			if (inName) nameHits++;
			const w = weight(term);
			const isGeneric = GENERIC_TERMS.has(term);
			if (!isGeneric && w > maxSpecificIdf) maxSpecificIdf = w;
			const nameMult = (isGeneric ? 1.5 : 2.5) / Math.sqrt(row.nameWords);
			const mult = inName ? nameMult : isGeneric ? 0.25 : inTrigger ? 1.5 : 1.0;
			score += w * mult;
		}
		if (!matched) continue;
		if (matched < 2 && nameHits === 0 && maxSpecificIdf < 5.0) continue;
		if (score >= MIN_SCORE) scored.push({ row, score });
	}
	scored.sort((a, b) => b.score - a.score);
	if (!scored.length) return "";
	const cutoff = scored[0].score * TOP_SCORE_RATIO;
	const top = scored.filter(item => item.score >= cutoff).slice(0, MAX_RESULTS);
	if (!top.length) return "";
	return [
		"<ecc-skill-hints>",
		"Skills matching this task; read a SKILL.md before acting if it fits:",
		...top.map(({ row }) => `- ${row.name}: ${truncateSummary(row.summary)} (${row.skillPath})`),
		"</ecc-skill-hints>",
	].join("\n");
}
