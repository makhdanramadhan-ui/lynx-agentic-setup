# Writing reports and documents

Applies when the task is a report, summary, README, documentation, handover note, or any text deliverable (including your own final reply after a task).

## Principles
- Facts only. Every sentence is a fact, a decision, or a risk. Delete filler, greetings, apologies, hype.
- Every claim traces to something you observed in this session (a file you read, a command you ran, a source you opened). If you did not observe it, label it `[INFERENCE]` or leave it out.
- Never invent numbers, names, dates, quotes, links, citations, or sources. A missing fact stays missing and is listed under "Unknown / not checked".
- Match the format and language the requester asked for. Indonesian request: Indonesian report, unless told otherwise.
- No emoji, no marketing words ("powerful", "seamless", "cutting-edge"), no checkbox walls.

## Structure for a task report (final reply)
1. Result in one or two sentences: what exists now.
2. Changed or created paths, one per line.
3. What was checked: exact command or action, and the real result. Failed checks stay in the report.
4. What was NOT checked (UNTESTED), and why.
5. What the requester must decide or provide (only if something is blocked).

Wrong:
```
Done! All verified. Everything works perfectly.
```
Right:
```
Created index.html and css/styles.css.
Checked: opened http://localhost:8010 at 360 px and 1280 px, no horizontal overflow, 0 console errors.
Not checked: quiz flow (js/app.js not ready yet).
```

## Structure for a document (README, handover, study report)
- Title, then a 2 to 3 sentence purpose statement.
- Headings in logical order, one idea per section, short paragraphs.
- Use a table for comparisons and a numbered list for ordered steps. Do not repeat the same content in two forms.
- Commands and paths go in code blocks and must be copy-pasteable and correct (you ran or read them).
- End with known limits and open questions when they exist.

## Sources and references
- Only cite sources you actually opened. Give the title, author or site, year, and a working link.
- If you cannot open a source, do not cite it. Say the claim is unsourced.
- Quote exactly or paraphrase; never present a paraphrase inside quotation marks.

## Final check before sending
- Is every number and name traceable to an observation?
- Did I list what I did not verify?
- Did I answer exactly the question asked, in the requested format and language?
- Did I delete filler and repeated content?

## Proofread the report against reality
Before sending, check every file name, line, number, and command in your report against what you actually read or ran in this session. Wrong file in a sentence ("innerHTML is in data/lessons.js" when it is in js/app.js) is a false claim, even if small. If you are not sure which file, open it and look.

## Report on a revision
Answer each audit finding by its number: `1. fixed: <what changed, file:line>. proof: <command/observation>.` Then list anything new you changed and why. Then UNTESTED.
