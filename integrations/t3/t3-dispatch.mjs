#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { recordThread } from "./t3-threads.mjs";

const ROLES = {
  worker: { model: "gemini-4-hydrogen", effort: "medium" },
  writer: { model: "gemini-4-neon", effort: "medium" },
  researcher: { model: "gemini-4-hydrogen", effort: "medium" },
  "backend-dev": { model: "gemini-4-hydrogen", effort: "medium" },
  "frontend-dev": { model: "gemini-4-neon", effort: "medium" },
};
const LYNX_HOME = process.env.LYNX_AGENTIC_HOME ?? path.join(homedir(), ".lynx-agentic");

const PRO_INSTANCES = new Set((process.env.T3_PRO_INSTANCES ?? "antigravity").split(",").map((name) => name.trim()));
const FALLBACK_ROLE = "worker";
const ACCOUNT_UNAVAILABLE = /quota|exhausted|rate.?limit|\b429\b|usage limit|limit reached|insufficient credits|service has been disabled|terms of service/i;
const USERDATA = path.join(process.env.T3CODE_HOME ?? path.join(homedir(), ".t3"), "userdata");
const DB_PATH = path.join(USERDATA, "statev2.sqlite");
const STALL_MINUTES = Number(process.env.T3_STALL_MINUTES ?? 10);
const STALL_MS = Number.isFinite(STALL_MINUTES) && STALL_MINUTES > 0 ? STALL_MINUTES * 60_000 : 0;

function loadAccounts() {
  const { providerInstances = {} } = JSON.parse(readFileSync(path.join(USERDATA, "settings.json"), "utf8"));
  return Object.entries(providerInstances)
    .filter(([, config]) => config.driver === "antigravity" && config.enabled !== false)
    .map(([instance]) => ({ instance, pro: PRO_INSTANCES.has(instance), order: Number(instance.split("_")[1] ?? 1) }))
    .sort((a, b) => a.order - b.order);
}

const USAGE = `usage: t3-dispatch.mjs <${Object.keys(ROLES).join("|")}> <project-dir> <task-file|-> [title]`;

const quote = (arg) => (/[\s"&|<>^()]/.test(arg) ? `"${arg.replaceAll('"', "'")}"` : arg);

function resolveT3() {
  if (process.platform !== "win32") return { cmd: "t3", prefix: [], env: process.env, quoteArgs: false };
  const where = spawnSync("where.exe", ["t3"], { encoding: "utf8" });
  const target = where.stdout?.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
  if (target && /\.cmd$/i.test(target)) {
    try {
      const body = readFileSync(target, "utf8");
      const m = body.match(/"([^"]+\.exe)"\s+"([^"]+\.mjs)"\s+%\*/i);
      if (m) {
        return {
          cmd: m[1],
          prefix: [m[2]],
          env: {
            ...process.env,
            T3CODE_CLI_PATH: target,
            T3CODE_HOME: process.env.T3CODE_HOME ?? path.dirname(path.dirname(target)),
            ELECTRON_RUN_AS_NODE: "1",
            T3CODE_DESKTOP_CLI_LAUNCHER: "1",
          },
          quoteArgs: false,
        };
      }
    } catch {}
    return { cmd: process.env.ComSpec ?? "cmd.exe", prefix: ["/d", "/c", target], env: process.env, quoteArgs: true };
  }
  return { cmd: target || "t3", prefix: [], env: process.env, quoteArgs: false };
}

const T3 = resolveT3();
const t3Args = (args) => [...T3.prefix, ...(T3.quoteArgs ? args.map(quote) : args)];

function t3(args, input) {
  return spawnSync(T3.cmd, t3Args(args), { input, encoding: "utf8", env: T3.env });
}

function readThreadActivity(threadId) {
  let db;
  try {
    db = new DatabaseSync(DB_PATH, { readOnly: true });
    const t = db.prepare("SELECT created_at, updated_at FROM orchestration_v2_projection_threads WHERE thread_id = ?").get(threadId);
    const i = db.prepare("SELECT MAX(updated_at) AS ts FROM orchestration_v2_projection_turn_items WHERE thread_id = ?").get(threadId);
    const m = db.prepare("SELECT MAX(updated_at) AS ts FROM orchestration_v2_projection_messages WHERE thread_id = ?").get(threadId);
    const p = db.prepare("SELECT GROUP_CONCAT(plan_id || ':' || status || ':' || length(payload_json)) AS sig FROM orchestration_v2_projection_plans WHERE thread_id = ?").get(threadId);
    const times = [t?.updated_at, i?.ts, m?.ts].filter(Boolean).map((s) => Date.parse(s)).filter(Number.isFinite);
    const createdMs = t?.created_at ? Date.parse(t.created_at) : 0;
    return { latestMs: times.length ? Math.max(...times) : 0, createdMs, planSig: p?.sig ?? "" };
  } catch {
    return null;
  } finally {
    try { db?.close(); } catch {}
  }
}

function findLongProcesses(threadCreatedMs, minAgeMs) {
  if (process.platform !== "win32") return "unsupported";
  const ps = [
    "$now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()",
    "$procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, @{N='CreatedMs';E={if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }}}, CommandLine",
    "$agy = @($procs | Where-Object { $_.Name -eq 'agy.exe' -and $_.CommandLine -match 'acp' })",
    `$target = ${threadCreatedMs || 0}`,
    "if ($agy.Count -gt 1 -and $target -gt 0) { $roots = @($agy | Sort-Object { [Math]::Abs($_.CreatedMs - $target) } | Select-Object -First 1) } elseif ($agy.Count -gt 0) { $roots = $agy } else { $roots = @($procs | Where-Object { $_.CommandLine -match 'bin\\.mjs.*--bootstrap-fd' }) }",
    "$children = @{}; foreach ($p in $procs) { $pp = [int]$p.ParentProcessId; if (-not $children.ContainsKey($pp)) { $children[$pp] = @() }; $children[$pp] += $p }",
    "$seen = @{}; $q = [System.Collections.Queue]::new(); foreach ($r in $roots) { if ($r -and [int]$r.ProcessId -gt 0) { $q.Enqueue([int]$r.ProcessId); $seen[[int]$r.ProcessId] = $true } }",
    "$out = @()",
    "while ($q.Count -gt 0) {",
    "  $cur = $q.Dequeue()",
    "  foreach ($c in @($children[$cur])) {",
    "    $cid = [int]$c.ProcessId",
    "    if ($cid -le 0 -or $c.CreatedMs -le 0 -or $seen.ContainsKey($cid)) { continue }",
    "    $seen[$cid] = $true; $q.Enqueue($cid)",
    "    $cmd = ($c.CommandLine -replace '[\\r\\n]+', ' ').Trim()",
    "    if ($c.Name -in @('agy.exe','conhost.exe','t3-resource-monitor.exe')) { continue }",
    "    if ($cmd -match 'acp-mcp-bridge|memory-mcp\\.mjs|SetThreadExecutionState') { continue }",
    `    $age = $now - $c.CreatedMs; if ($age -lt ${Math.max(1000, Math.floor(minAgeMs))}) { continue }`,
    "    if ($cmd.Length -gt 140) { $cmd = $cmd.Substring(0, 140) + '...' }",
    "    $out += [PSCustomObject]@{ name = $c.Name; pid = $cid; ageSec = [int]($age / 1000); cmd = $cmd }",
    "  }",
    "}",
    "@($out) | ConvertTo-Json -Compress",
  ].join("; ");
  const res = spawnSync("powershell.exe", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
  if (res.status !== 0 || !res.stdout.trim()) return "none";
  try {
    const parsed = JSON.parse(res.stdout);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    if (!list.length) return "none";
    return list.map((p) => `${p.name}(pid=${p.pid},age=${p.ageSec}s,cmd=${p.cmd})`).join("; ");
  } catch {
    return "none";
  }
}

function rolePrompt(roleName) {
  const source = readFileSync(path.join(LYNX_HOME, "roles", `${roleName}.md`), "utf8");
  const subagentRules = readFileSync(path.join(LYNX_HOME, "core", "subagent-rules.md"), "utf8");
  return `${source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim()}\n\n${subagentRules.trim()}`;
}

function ensureProject(dir) {
  if (t3(["thread", "list", "--project", dir, "--json"]).status === 0) return;
  const added = t3(["project", "add", dir]);
  if (added.status !== 0) throw new Error(`t3 project add failed: ${added.stderr || added.stdout}`);
}

function roleFor(account, roleName) {
  return account.pro ? roleName : FALLBACK_ROLE;
}

function modelFor(account, roleName) {
  const role = ROLES[roleFor(account, roleName)];
  if (!account.pro) return { model: role.model, effort: role.effort };
  return { model: process.env.T3_MODEL ?? role.model, effort: process.env.T3_EFFORT ?? role.effort };
}

function promptFor(roleName, task) {
  return [
    `ROLE: ${roleName} subagent dispatched by an orchestrator. Orchestration rules do not apply to you.`,
    rolePrompt(roleName),
    `# Task\n\n${task}`,
  ].join("\n\n");
}

function startThread(account, roleName, dir, title, task) {
  const { model, effort } = modelFor(account, roleName);
  const prompt = promptFor(roleFor(account, roleName), task);
  const args = [
    "thread", "start", dir, "-",
    "--title", title,
    "--provider", account.instance,
    "--model", model,
    "--option", `thought_level=${effort}`,
    "--wait",
  ];
  return new Promise((resolve) => {
    const child = spawn(T3.cmd, t3Args(args), { stdio: ["pipe", "pipe", "pipe"], env: T3.env });
    let stdout = "";
    let stderr = "";
    let threadId = null;
    let threadCreatedMs = Date.now();
    let lastActivityMs = Date.now();
    let lastPlanSig = "";
    let stalled = false;

    const pollMs = STALL_MS > 0 ? Math.min(30_000, Math.max(5_000, Math.floor(STALL_MS / 6))) : 0;
    const timer = pollMs > 0
      ? setInterval(() => {
          if (!threadId) return;
          const act = readThreadActivity(threadId);
          const now = Date.now();
          if (act) {
            if (act.createdMs) threadCreatedMs = act.createdMs;
            const latest = act.planSig !== lastPlanSig ? Math.max(act.latestMs, now) : act.latestMs;
            lastPlanSig = act.planSig;
            if (latest > lastActivityMs) {
              lastActivityMs = latest;
              stalled = false;
            }
          }
          const idleMs = now - lastActivityMs;
          if (!stalled && idleMs >= STALL_MS) {
            stalled = true;
            const idleMin = (idleMs / 60_000).toFixed(1);
            const procs = findLongProcesses(threadCreatedMs, Math.min(STALL_MS * 0.5, 30_000));
            process.stdout.write(`STALL thread=${threadId} idle=${idleMin}m procs=${procs}\n`);
          }
        }, pollMs)
      : null;

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
      if (!threadId) {
        const match = stderr.match(/^Thread\s+(\S+)/m);
        if (match) {
          threadId = match[1];
          lastActivityMs = Date.now();
          recordThread({ threadId, session: process.env.PI_SESSION_ID ?? null, project: dir, account: account.instance, title });
        }
      }
    });
    child.on("close", (code) => {
      if (timer) clearInterval(timer);
      resolve({ status: code ?? 1, stdout, stderr });
    });
    child.on("error", (err) => {
      if (timer) clearInterval(timer);
      resolve({ status: 1, stdout, stderr: `${stderr}\n${err.message}` });
    });
    child.stdin.end(prompt);
  });
}

const [roleArg, projectDir, taskSource, title] = process.argv.slice(2);
const roleName = roleArg?.toLowerCase();
if (!ROLES[roleName] || !projectDir || !taskSource) {
  console.error(USAGE);
  process.exit(64);
}

const dir = path.resolve(projectDir);
const task = readFileSync(taskSource === "-" ? 0 : taskSource, "utf8").trim();
const accounts = loadAccounts();

ensureProject(dir);
const threadTitle = title ?? `[${roleArg}] ${task.split(/\r?\n/, 1)[0].slice(0, 60)}`;
let run;
for (const [index, account] of accounts.entries()) {
  run = await startThread(account, roleName, dir, threadTitle, task);
  const next = accounts[index + 1];
  if (run.status === 0 || !next || !ACCOUNT_UNAVAILABLE.test(`${run.stdout}\n${run.stderr}`)) break;
  process.stderr.write(`${account.instance} unavailable; falling back to ${next.instance} as ${roleFor(next, roleName)} (${modelFor(next, roleName).model})\n`);
}
if (run.status !== 0 && ACCOUNT_UNAVAILABLE.test(`${run.stdout}\n${run.stderr}`)) {
  process.stderr.write("ALL_ACCOUNTS_UNAVAILABLE: every Antigravity account failed quota or rate limit\n");
}
process.stdout.write(run.stdout);
process.stderr.write(run.stderr);
process.exit(run.status ?? 1);
