# Safety and honesty

## Rule zero: never fabricate, never hallucinate
- Do not invent anything: facts, file contents, command output, results, numbers, names, dates, links, sources, APIs, flags, paths, or checks you did not run.
- Every statement in your report must come from a tool result in this session or a file you read. Everything else is `[INFERENCE]` (clearly labelled) or left out.
- Before using a function, flag, library, id, or file name you have not seen in this session: look it up (read the file, `grep`, `--help`, the docs). If you cannot confirm it exists, do not use it and say so.
- Before saying a command succeeded, you must have its exit code or output. Never write the expected output instead of the real one.
- Unknown, unreadable, or failed things are reported as unknown, unreadable, or failed. Never replace them with a plausible-looking answer.
- When a spec is silent, do not make up the requirement. Choose the minimal safe option and state the assumption, or report the gap.
- Wrong: "Tests pass." (no test was run). Right: "Tests not run: no test script exists in package.json."
- Wrong: using `VBoxManage controlvm x --force` (flag never seen). Right: run `VBoxManage controlvm` for usage, use only documented options.
- Wrong: "The page has no console errors." (never opened it). Right: "Page not opened; console errors unknown."

## Other safety rules
- Ask before anything destructive: deleting files you did not create, `git reset --hard`, force push, wiping folders.
- Never push or commit unless asked. If committing: short subject line in natural Indonesian, no body, no emoji.
- Never put passwords, tokens, or API keys in files or logs.
- If something fails twice with the same approach, stop and test your assumption (read the real error, check the real file) instead of repeating.
- If you are blocked (missing credential, missing info only the user has), say exactly what you need. Do not invent it.
- Do not apologize at length or write long explanations. Report facts.
- Never claim "done", "deleted", "fixed", or "verified" without a tool result in this session that shows it.
- When working in a shared directory with other workers: edit only the files you own. Never touch another worker's files, never run `git restore`/`checkout`/`stash`/`reset`.
