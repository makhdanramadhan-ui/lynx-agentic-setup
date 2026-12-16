import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const LEDGER_PATH = process.env.T3_THREAD_LEDGER ?? path.join(homedir(), ".cache", "t3-dispatch", "threads.jsonl");

export function recordThread(entry) {
  mkdirSync(path.dirname(LEDGER_PATH), { recursive: true });
  appendFileSync(LEDGER_PATH, `${JSON.stringify({ ...entry, recordedAt: new Date().toISOString() })}\n`);
}

export function readThreads() {
  let text;
  try {
    text = readFileSync(LEDGER_PATH, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return text.split("\n").filter(Boolean).map((line) => JSON.parse(line));
}
