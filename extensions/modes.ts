// Alt+Shift+P cycles: default (build, solo, no label) -> Plan (OMP-native, read-only) -> Orchestrator (red label, leads subagents) -> default.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Plan-mode instructions stay in chat history after exit, so the message must explicitly revoke them.
const orchestratorOn = () => {
  let rules = "";
  try { rules = fs.readFileSync(path.join(os.homedir(), ".omp", "agent", "orchestrator.md"), "utf8"); } catch (_) {}
  return `[SYSTEM NOTICE from the mode extension, not a user message. It is not a reprimand or a new user directive: do NOT edit RULES.md or record anything because of it.] ORCHESTRATOR MODE is now ACTIVE. PLAN MODE IS OFF: any earlier plan-mode or read-only instruction no longer applies; you may read, edit, and execute normally. The global RULES.md still applies in full. Additionally follow these orchestrator-only rules:\n\n${rules || "(orchestrator.md missing: lead subagents, audit with real exit codes, report skipped items.)"}`;
};

const ORCHESTRATOR_OFF = `[SYSTEM NOTICE from the mode extension, not a user message or directive: do NOT edit RULES.md because of it.] ORCHESTRATOR MODE is now OFF. Back to the default: work solo with your own tools and NEVER call the task tool or any subagent.`;

// OMP strips ANSI from extension status text and paints it with the theme accent, so red is done by
// switching to a theme variant whose only difference is accent=red.
const BASE_THEME = "opencode-dark";
const RED_THEME = "opencode-dark-orchestrator";

const T3_ROLES = "worker, writer, researcher, backenddev, frontenddev";
const T3_DISPATCH = /t3-dispatch|\bt3(?:\.cmd)?["']?\s+thread\s+(?:start|send)\b/;
const FALLBACK_AGENT = "worker-luna";

export default function (pi) {
  let orchestrator = process.env.OMP_MODE === "orchestrator";
  let planActive = false;

  const show = (ctx) => {
    try { ctx.ui.setStatus("agent-mode", orchestrator ? "Orchestrator" : undefined); } catch (_) {}
    try {
      Promise.resolve(ctx.ui.setTheme(orchestrator ? RED_THEME : BASE_THEME)).then(
        (r) => { if (r && r.success === false) ctx.ui.notify(`Theme switch failed: ${r.error}`, "warning"); },
        () => {},
      );
    } catch (_) {}
  };

  const setOrchestrator = (on, ctx) => {
    if (orchestrator === on) return;
    orchestrator = on;
    show(ctx);
    pi.sendMessage(
      { customType: "agent-mode", content: on ? orchestratorOn() : ORCHESTRATOR_OFF, display: false },
      { deliverAs: "nextTurn" },
    );
  };

  pi.on("session_start", async (_e, ctx) => {
    if (ctx?.agent?.kind !== "main") return;
    planActive = ctx.sessionModes?.getState?.().plan?.status === "active";
    // Only touch the theme when it must change: never override a theme the user picked.
    if (orchestrator || ctx.ui.theme?.name === RED_THEME) show(ctx);
  });

  const reinject = async (_e, ctx) => {
    if (!orchestrator || ctx?.agent?.kind === "subagent") return;
    pi.sendMessage({ customType: "agent-mode", content: orchestratorOn(), display: false }, { deliverAs: "nextTurn" });
  };
  pi.on("session_compact", reinject);
  pi.on("session_clear", reinject);

  pi.on("mode_changed", async (e, ctx) => {
    planActive = e?.state?.plan?.status === "active";
    if (planActive && orchestrator) setOrchestrator(false, ctx);
  });

  pi.on("before_subagent_spawn", async (e) => {
    if (!orchestrator && !planActive) {
      return { block: true, reason: "Default (build) mode works solo with no subagents. Press Alt+Shift+P twice to reach Orchestrator mode." };
    }
    if (!orchestrator) return;
    if ((typeof e?.agent === "string" ? e.agent : e?.agent?.name) === FALLBACK_AGENT) return;
    return { block: true, reason: `Orchestrator delegates to Gemini threads in T3 Code (roles: ${T3_ROLES}): node ~/.omp/agent/scripts/t3-dispatch.mjs <role> <project-dir> <task-file> (async bash job). OMP subagents are disabled except ${FALLBACK_AGENT}, the last resort once every Antigravity account is unavailable.` };
  });

  pi.on("tool_call", async (e, ctx) => {
    const command = e?.input?.command;
    if (e?.toolName !== "bash" || typeof command !== "string" || !T3_DISPATCH.test(command)) return;
    if (orchestrator && ctx?.agent?.kind === "main") return;
    return { block: true, reason: "T3 Code subagent dispatch is Orchestrator-mode only. Default mode works solo." };
  });

  const planState = (ctx) => ctx.sessionModes?.getState?.().plan?.status ?? "inactive";

  pi.registerShortcut("alt+shift+p", {
    description: "Cycle mode: default -> Plan -> Orchestrator -> default",
    handler: async (ctx) => {
      if (!ctx.sessionModes) return ctx.ui.notify("Mode cycling needs the TUI", "warning");
      if (planState(ctx) !== "inactive") {
        // OMP exits plan via "paused" first; exit again until fully inactive (paused plan is skipped on purpose).
        for (let i = 0; i < 3 && planState(ctx) !== "inactive"; i++) {
          const r = await ctx.sessionModes.set({ mode: "plan", action: "exit" });
          if (!r?.ok) return ctx.ui.notify(r.message, "warning");
        }
        planActive = false;
        if (planState(ctx) !== "inactive") return ctx.ui.notify(`Plan mode still ${planState(ctx)}`, "warning");
        setOrchestrator(true, ctx);
      } else if (orchestrator) {
        setOrchestrator(false, ctx);
      } else {
        const r = await ctx.sessionModes.set({ mode: "plan", action: "enter" });
        if (!r?.ok) ctx.ui.notify(r?.message ?? "Could not enter plan mode", "warning");
      }
    },
  });
}
