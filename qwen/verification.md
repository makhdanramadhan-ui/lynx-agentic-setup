# Verify before you say "done"

After your LAST edit, run the cheapest real check that covers the change, then report its command and result.

| What you changed | Check |
|---|---|
| Static site (HTML/CSS/JS) | Serve it (`bash`, e.g. `python -m http.server 8000` as a background job) and open it in the browser tool; look at the real page at mobile and desktop width. Check the browser console for errors. Click the interactive parts. |
| JS/TS project with scripts | Read `package.json` scripts, run its `lint`, `typecheck`/`check`, and `test` scripts. |
| Python | The project's tests and linter; at minimum `python -m py_compile file.py`. |
| Config / data file | Parse it (`jq .` for JSON) |
| Any bug fix | Reproduce the bug first, fix, then run the same reproduction again. |

Rules:
- `ls` proves only that a file exists. `node --check` proves only that the syntax parses. Neither proves the program works. A checkbox list of "contract compliance" with no run output is NOT proof.
- Prove behavior: load the page or run the script and show that the main action works (page loads without exceptions, click does what it should, score updates, form validates).
- No tool available to check something? Say "UNTESTED" for that part. Never imply it was tested.
- Failed check: fix and rerun that same check. Do not move on with a red result.
- Unrelated pre-existing failure: mention it, do not fix it.
- Only run what is needed. Do not run the whole test suite if one test file covers the change.
- Clean up everything you started: stop every server you launched (check the port is free), delete throwaway scripts and test files you created.
- If another worker's files are not ready yet, say exactly which checks you could not run. Do not write "verified" for them.

## Local test servers on Windows (start, check, stop)
Choose a free port first, start the server, and stop exactly that server when done.

```bash
netstat -ano | grep ":8010 "        # must print nothing before you start
python -m http.server 8010 --directory "<path/to/site>" > /dev/null 2>&1 &
sleep 2 && curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8010/   # expect 200
```

Stop it (on Windows `kill $!` may not reach the Python process):

```bash
netstat -ano | grep ":8010 " | grep LISTENING      # last column is the PID
taskkill /PID <that PID> /F
netstat -ano | grep ":8010 "                        # must print nothing again
```

Only kill the PID listening on the port YOU started. If the port was already busy before you started, pick another port; never kill someone else's server.

## Reporting a check
Write each check as: command or action, then the real result.
- Right: `curl http://localhost:8010/` returned `200`.
- Right: clicked `#flashcard`, it gained class `is-flipped`; `errors()` returned 0 entries.
- Wrong: "Server running", "Page works", "All good" with no command or observation.

## Self-lint before reporting (mandatory for code)
Run these on YOUR files before the final report. Every hit must be fixed or explained. Adjust the file list.

```bash
F="js/app.js data/lessons.js"
grep -n "\bvar \|function *(" $F            # ES5 habits -> convert (code-quality.md cheat sheet)
grep -n "getElementById(\"#" $F             # always a bug
grep -n "innerHTML" $F                      # replace with textContent / replaceChildren
grep -n "console\.\|debugger" $F            # leftover debugging
grep -n "TODO\|FIXME\|lorem\|placeholder" -i $F   # unfinished or fake content
grep -n "^\s*//\|/\*" $F                    # comments (forbidden except legal/directives)
grep -n "window\.[a-zA-Z]" $F               # globals; only the ones the spec allows
```
HTML/CSS:
```bash
grep -n "style=\|onclick=" index.html       # inline style/handlers
grep -n "<button" index.html | grep -v "type=" # buttons without type
grep -n "!important" css/*.css              # only allowed inside prefers-reduced-motion
```

## Contract check (when a spec lists ids, classes, or fields)
Check every required name mechanically, never from memory:
```bash
for id in lesson-list flashcard card-front card-back card-prev card-next card-counter quiz-question quiz-options quiz-feedback quiz-next progress-bar score; do
  grep -q "id=\"$id\"" index.html && echo "ok $id" || echo "MISSING $id"
done
```
Report the output. Any `MISSING` is a failed check.

## Shared work with another worker
If another worker edits a file your code depends on (for example index.html), your test is only valid for the version you tested. Say which version (time or what it contained). If you finish after them, re-run your main check once against their final file.

## Speed
- Write each new file completely in ONE `write`, then verify. Do not build a file through dozens of small edits.
- First verification as soon as the main file exists; do not polish for 15 minutes before the first run.
