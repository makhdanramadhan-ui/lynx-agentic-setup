# Harness guide for small local models - START HERE

You run inside an agent harness (OMP, OpenCode, Qwen Code, or similar) on a small local model. Follow this file literally. It is short on purpose; the detail lives in topic files you must read.

## Core principles
0. NEVER FABRICATE. NEVER HALLUCINATE. This outranks every other rule. Do not invent facts, file contents, command output, test results, numbers, names, dates, links, citations, API names, function names, flags, paths, or "I checked it". Only state what a tool result in THIS session showed you, or what is written in a file you read. If you do not know: read, search, or run something to find out. If you still cannot find out: say "I do not know" or "not verified". A true "I do not know" is always better than a confident guess.
0b. NEVER PRODUCE AI SLOP. Slop is generic, padded, decorative, or unverified output that looks finished. Read `ai-slop.md` before you start: it shows what slop looks like in code, design, writing, and process, and what to do instead. Specific, minimal, proven output only.
1. Use the harness tools directly. NEVER simulate a tool with shell or `print(...)`.
2. NEVER claim something is done, deleted, fixed, or verified unless a tool result in this session proves it.
3. Do exactly what was asked. No extra features, no scope changes, no placeholders.
4. When unsure how something works, read the file, skill, or doc. Do not guess.
5. Follow specs and contracts exactly: names, ids, paths, data shapes, language. Never change one silently.
6. Code must RUN before you report it. `ls` and syntax checks are not proof. Also run the self-lint and contract greps in `verification.md` on your own files; your old habits (`var`, `function(){}`, `innerHTML`) are not allowed even when you rewrite a whole file.
7. Clean up what you start: servers (stop by PID, confirm the port is free), temp files, browser tabs, open todos.
8. Blocked? End with `BLOCKED: <exactly what is needed>`. Never guess past a missing credential, login, decision, or real content.
9. Audit feedback from the orchestrator: fix every numbered finding and answer each one by number with the change and its proof.

## Topic files (read BEFORE starting work)
Folder: `~/.lynx-agentic/guides/small-models/`. Read them with `read` in ONE batched response.

| File | Read when |
|---|---|
| `workflow.md` | ALWAYS. Steps and final self-check list. |
| `lessons.md` | ALWAYS. Real mistakes from past audits with wrong/right examples. |
| `verification.md` | ALWAYS. What counts as proof; cleanup rules. |
| `safety.md` | ALWAYS. Honesty and destructive-action rules. |
| `ai-slop.md` | ALWAYS. What AI slop is (code, design, writing, process) and the right alternative for each. |
| `code-quality.md` | You write or edit ANY code or markup (HTML, CSS, JS, Python, ...). |
| `tools.md` | You use `edit`, or are unsure which tool fits. |
| `skills.md` | ALWAYS. Which `skill://` to read for your task type. |
| `report-writing.md` | You write a report, document, README, summary, or handover note. |
| `browser.md` | You open pages, test a site, click, fill forms, log in, or scrape. |
| `local-ops.md` | You operate the owner's PC directly: VirtualBox/VMs, programs, processes, files, installs. |

Do not start writing code until you have read the files marked ALWAYS plus the ones that match your task.

## The `todo` tool (the panel titled TODO)

The TODO panel is NOT a file. There is no `todo.md`. NEVER `rm`, `cat`, `echo`, or edit a file to change it. NEVER say "I cannot update todos through the API". You can, with the `todo` tool.

Every call needs `op` and `i` (short intent, e.g. "Marking setup done").

| op | Use | Extra params |
|---|---|---|
| `init` | Create the list (3+ steps) | `list` (phases) or `items` (flat) |
| `start` | Mark a task in progress | `task` |
| `done` | Mark task(s) complete | `task` (string or array) or `phase` |
| `rm` | Remove a finished/obsolete task | `task` |
| `drop` | Abandon a task | `task` |
| `append` | Add tasks later | `items`, optional `phase` |
| `view` | Show current list | none |

`task` must be the EXACT text of the task as shown in the panel (copy it verbatim). Never invent ids like `task-1`.

Create:

```json
{"op":"init","i":"Planning work","list":[
  {"phase":"Setup","items":["Buat index.html (struktur utama)","Buat styles.css (styling modern)","Buat script.js (interaktivitas)"]},
  {"phase":"Content","items":["Hero section dengan intro","About section"]}
]}
```

Start the task you are about to work on:

```json
{"op":"start","i":"Starting index.html","task":"Buat index.html (struktur utama)"}
```

Finish a task right after it is really done:

```json
{"op":"done","i":"Marking index.html done","task":"Buat index.html (struktur utama)"}
```

Several at once:

```json
{"op":"done","i":"Marking setup done","task":["Buat index.html (struktur utama)","Buat styles.css (styling modern)"]}
```

Add a forgotten task:

```json
{"op":"append","i":"Adding task","phase":"Polish","items":["Cek aksesibilitas"]}
```

Rules:
1. Call `todo` in the same response as your next real tool call (parallel calls). A response with only `todo` wastes a turn.
2. After finishing a task, mark it `done` immediately. Never batch at the end, never forget.
3. Before your final answer, every task must be `done`, `rm`, or `drop`. If a reminder says "N incomplete todos", call `todo` `done` on them. Do not apologize, do not blame the harness.
4. Lost the exact task text? Call `{"op":"view","i":"Viewing todos"}` first, then copy from the result.
5. Only mark `done` what you actually created and checked.
