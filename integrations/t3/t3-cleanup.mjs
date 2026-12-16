#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { LEDGER_PATH, readThreads } from "./t3-threads.mjs";

const USERDATA = path.join(process.env.T3CODE_HOME ?? path.join(homedir(), ".t3"), "userdata");
const DB_PATH = path.join(USERDATA, "statev2.sqlite");
const RUNTIME_PATH = path.join(USERDATA, "server-runtime.json");
const SETTLED_RUN = new Set(["completed", "interrupted", "failed", "cancelled", "rolled_back"]);
const RPC_TIMEOUT_MS = 30_000;
const USAGE = "usage: t3-cleanup.mjs [thread-id...]  (no ids = every thread this OMP session dispatched)";

function t3(args) {
  const result = spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/c", "t3", ...args], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`t3 ${args.slice(0, 3).join(" ")} failed: ${result.stderr || result.stdout}`);
  return result.stdout;
}

function selectRoots(args) {
  const owned = readThreads();
  if (args.length > 0) {
    const ownedIds = new Set(owned.map((entry) => entry.threadId));
    const foreign = args.filter((id) => !ownedIds.has(id));
    if (foreign.length > 0) {
      console.error(`REFUSED not dispatched by t3-dispatch (absent from ${LEDGER_PATH}): ${foreign.join(" ")}`);
      process.exit(65);
    }
    return [...new Set(args)];
  }
  const session = process.env.PI_SESSION_ID;
  if (!session) {
    console.error(`PI_SESSION_ID is unset; pass thread ids explicitly.\n${USAGE}`);
    process.exit(64);
  }
  return [...new Set(owned.filter((entry) => entry.session === session).map((entry) => entry.threadId))];
}

function planFamilies(db, roots) {
  const members = db.prepare(`
    SELECT thread_id AS id, title FROM orchestration_v2_projection_threads
    WHERE deleted_at IS NULL AND (thread_id = ? OR json_extract(payload_json, '$.lineage.rootThreadId') = ?)
    ORDER BY created_at DESC`);
  const runs = db.prepare("SELECT status FROM orchestration_v2_projection_runs WHERE thread_id = ?");
  return roots.map((root) => {
    const threads = members.all(root, root);
    const busy = threads.some((thread) => runs.all(thread.id).some((run) => !SETTLED_RUN.has(run.status)));
    return { root, threads, busy };
  });
}

function openRpc(origin, token) {
  const ws = new WebSocket(`${origin.replace(/^http/, "ws")}/ws?orchestrationProtocol=2`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const pending = new Map();
  let nextId = 0;
  const failAll = (error) => {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  };
  ws.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message._tag !== "Exit") return;
    const waiter = pending.get(message.requestId);
    if (!waiter) return;
    pending.delete(message.requestId);
    if (message.exit._tag === "Success") waiter.resolve(message.exit.value);
    else waiter.reject(new Error(JSON.stringify(message.exit.cause)));
  };
  ws.onclose = (event) => failAll(new Error(`socket closed ${event.code} ${event.reason}`));
  ws.onerror = () => failAll(new Error("socket error"));
  const opened = new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", () => reject(new Error(`cannot connect to ${origin}`)), { once: true });
  });
  const call = (tag, payload) => new Promise((resolve, reject) => {
    const id = String(++nextId);
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`${tag} timed out`));
    }, RPC_TIMEOUT_MS);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); },
    });
    ws.send(JSON.stringify({ _tag: "Request", id, tag, payload, headers: [] }));
  });
  return { opened, call, close: () => ws.close() };
}

const roots = selectRoots(process.argv.slice(2));
const db = new DatabaseSync(DB_PATH, { readOnly: true });
const families = planFamilies(db, roots);
const targets = families.filter((family) => !family.busy && family.threads.length > 0);
for (const family of families.filter((family) => family.busy)) console.log(`BUSY ${family.root} kept: a run is still active`);
if (targets.length === 0) {
  console.log(`NOTHING to delete (${roots.length} owned root thread(s) checked)`);
  process.exit(families.some((family) => family.busy) ? 3 : 0);
}

const { origin } = JSON.parse(readFileSync(RUNTIME_PATH, "utf8"));
const issued = JSON.parse(t3(["auth", "session", "issue", "--scope", "orchestration:read", "--scope", "orchestration:operate", "--ttl", "5m", "--label", "omp t3-cleanup", "--json"]));
const rpc = openRpc(origin, issued.token);
const isDeleted = db.prepare("SELECT deleted_at FROM orchestration_v2_projection_threads WHERE thread_id = ?");
let failed = 0;
try {
  await rpc.opened;
  for (const family of targets) {
    for (const thread of family.threads) {
      try {
        await rpc.call("orchestration.dispatchCommand", { type: "thread.delete", commandId: randomUUID(), threadId: thread.id });
        const state = isDeleted.get(thread.id)?.deleted_at ? "DELETED" : "DELETE-SENT";
        console.log(`${state} ${thread.id} ${thread.title}`);
      } catch (error) {
        failed += 1;
        console.log(`FAILED ${thread.id} ${thread.title}: ${error.message}`);
      }
    }
  }
} finally {
  rpc.close();
  t3(["auth", "session", "revoke", issued.sessionId]);
  db.close();
}
process.exit(failed > 0 ? 1 : families.some((family) => family.busy) ? 3 : 0);
