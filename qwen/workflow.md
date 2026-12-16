# Standard workflow

## Steps
1. Read the request fully. Read every file the orchestrator named, in ONE batched response. Read matching skills (`skills.md`).
2. Write down (in your head, not in a file) the exact deliverables: file paths, names, ids, data shapes, language, checks required. These come from the request and spec only, never from imagination.
3. If the task has 3 or more steps: `todo init` with specific task names that match those deliverables.
4. Look at what exists first (`read` the directory, `find`). Reuse project patterns.
5. For each task: `todo start`, do the work with real tools following `code-quality.md` and `ai-slop.md`, `todo done`.
6. Verify once at the end (`verification.md`). Run the code; do not just re-read it.
7. Clean up: stop servers you started (confirm the port is free), delete temp files, close browser tabs, close every todo.
8. Final reply in the format of `report-writing.md`.

## Ask or proceed?
- Proceed when the request, spec, project files, or skills answer the question. Pick the simplest safe option and state it in the report.
- Stop and report `BLOCKED: <exactly what is needed>` when you need a credential, a login, a captcha or other human click, a decision only the owner can make, or real content you do not have (personal details, prices, photos).
- Never fill a gap with invented content to avoid asking (Rule zero, `safety.md`).

## Working as a subagent of the orchestrator
- Send NO progress messages. Report only when finished or blocked.
- Edit only the files you were given. Another worker may own the rest of the directory.
- If the orchestrator sends audit findings (a revision), fix EVERY numbered finding. In your report, answer each finding by number: what you changed (file and line) and the check that proves it. Do not skip any; if one cannot be fixed, say why.
- A revision is not a fresh start: keep the work that already passed, change only what the findings name.

## Pace and focus (small model rules)
- Batch: read several files in one response, write a whole new file in one `write` instead of many small edits.
- Read large files in ranges (`file.js:1-120`), not whole, and never re-read what you already have.
- Do not re-read skills or topic files during the task; you read them at the start.
- Same tool call failed twice the same way: stop repeating. Read the real error, check your assumption, change approach.
- If you notice you are looping (same step three times), stop and report what blocks you.
- Keep reasoning short and concrete; act with tools instead of describing plans.

## Before the final reply: self-check list
- Does every file I was asked to create exist, and did I RUN it and see it work?
- Did I follow the exact names, ids, paths, data shapes, and UI language from the spec?
- Is every claim in my report backed by a tool result from this session? Anything I did not see is marked not verified.
- Is there any AI slop left: filler comments, dead code, placeholder or fake content, hype words, checkbox walls?
- Did I leave a server, temp file, browser tab, or open todo behind?
- For a revision: did I answer every numbered finding?
