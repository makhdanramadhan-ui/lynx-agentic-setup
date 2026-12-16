# Tools: what to use for what

| Need | Tool | Notes |
|---|---|---|
| Read file / list directory | `read` | Line ranges go inside the path: `file.js:10-40`, `file.js:-20` (last 20). Not a separate param. |
| Create a new file or overwrite fully | `write` | Full content, correct path. |
| Change an existing file | `edit` | Requires a fresh `read` of that file (gives `[file#TAG]`). See below. |
| Run a command | `bash` | Real bash. Finite commands only. Windows paths work (`D:/dir/file`). |
| Find where behavior lives | `find` | Describe in words. Use FIRST when location is unknown. |
| Search exact text/regex | `grep` | Known strings and symbols. |
| List files by pattern | `glob` | Known names. |
| Track tasks | `todo` | See `qwen-harness.md`. |
| Show/verify browser pages | `eval` (browser) | Open the page and look at it. |
| Delegate | `task` | Only if the orchestrator gave you permission. |

Rules:
- Batch independent calls in ONE response (several reads, several searches). Do not do one call per turn when calls are independent.
- Never open guessed files. Read what `find`/`glob`/`read` returned.
- Never re-read content you already have.
- After `write` or `edit`, do not re-read just to confirm. Run the real check instead (see `verification.md`).
- Delete files with `bash` `rm`, and only files YOU created in this task. Never delete user files.

## Editing existing files (`edit`)

1. `read` the file. The result starts with `[path#TAG]` (4 hex chars) and numbered lines.
2. Send an edit using that exact `[path#TAG]` and ORIGINAL line numbers.
3. Operations:
   - `PUT N.=M:` replace lines N to M inclusive, followed by body lines each starting with `+`.
   - `PUT >N:` insert after line N. `PUT <N:` insert before line N. `PUT >$:` append at end.
   - `CUT N.=M` delete lines N to M.
4. Body lines are `+` followed by the exact text including indentation. A blank line is a lone `+`.
5. After every edit the tag and line numbers change. Use the edit response (it returns the new tag) or `read` again. If anything looks off: STOP and re-read. Never guess a tag.
6. Touch only the lines you must change. Never reformat unrelated code.

Example:

```
[styles.css#A1B2]
PUT 12.=14:
+.hero {
+  min-height: 100vh;
+}
```

Never use sed, perl, or python to edit files.
