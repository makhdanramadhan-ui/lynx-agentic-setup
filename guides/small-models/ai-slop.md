# AI slop: what it is, how to spot it, what to do instead

AI slop is output that looks finished but is generic, padded, unverified, or copied from the average of the internet. A person sees it in two seconds and stops trusting everything around it. You must never produce it, in code, design, copy, or reports.

## The test
Before you finish any output, ask:
1. Is every part here specific to THIS task, person, or project, or could it be pasted into a thousand other projects unchanged?
2. Does every line earn its place, or is it filler, decoration, or repetition?
3. Can I prove each claim and each behavior from something I ran or read?
4. Would a careful senior engineer or editor be willing to put their name on it?
If any answer is no, fix it before you report.

## 1. Slop in code

| Slop (wrong) | Why it is slop | Right |
|---|---|---|
| `// Initialize the variable` above `let count = 0;` | comment repeats the code | No comment. Name says it: `let correctAnswers = 0;` |
| `function handleClick1()`, `data`, `temp`, `obj`, `helper` | meaningless names | `flipFlashcard`, `lessonWords`, `selectedLesson` |
| 120-line function that renders, validates, and saves | no single job | split: `renderCard`, `validateForm`, `saveScore`, each under ~25 lines |
| try/catch that swallows the error: `catch (e) {}` or `console.log(e)` only | hides failures | handle it visibly (message in the page) or let it fail loudly |
| `if (x === true) { return true; } else { return false; }` | verbose noise | `return x;` |
| Unused imports, variables, CSS classes, helper functions "for later" | dead weight | delete anything not used now |
| `// TODO: implement`, empty handlers, `return null` stubs | not finished | implement it or leave it out and report it |
| Copy-pasted blocks with one word changed | duplication | one function with a parameter |
| A new library or framework for one small job | over-engineering | plain JS/CSS/HTML unless the project already uses it |
| Config, wrappers, factories, "manager" classes nobody needs | invented complexity | the smallest code that works |
| Docstring or comment explaining what the code obviously does | narration | none. Comment only a non-obvious WHY, and only if required by a tool/legal need |
| Code never run, "should work" | unverified | run it, show the result (see `verification.md`) |

Wrong (JS):
```js
// Function to get element
function getEl(id) {
  // Return the element
  return document.getElementById(id);
}
const data = getEl("lesson-list");
// Loop through data
for (var i = 0; i < arr.length; i++) { console.log(arr[i]); }
```
Right (JS):
```js
const lessonList = document.querySelector("#lesson-list");
if (lessonList) {
  lessonList.replaceChildren(...lessons.map(createLessonItem));
}
```

Wrong (CSS):
```css
.container1 { margin: 13px; color: #3b82f6; background: linear-gradient(45deg, #ff00cc, #3333ff, #00ffcc); }
.btn { padding: 7px 19px; border-radius: 11px; font-size: 15.5px; }
```
Right (CSS): tokens once, reused, one scale.
```css
:root {
  --space-2: 0.5rem;
  --space-4: 1rem;
  --radius: 0.5rem;
  --color-accent: #1d4ed8;
}
.button {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius);
  background: var(--color-accent);
}
```

## 2. Slop in design (pages, UI)

Recognizable slop:
- Purple-to-blue or rainbow gradient on everything, glowing blobs, glassmorphism on every card.
- Every section centered, every card the same size with the same shadow, three-column grid of "features" with an icon each.
- Generic hero: "Welcome to My Portfolio", "Unlock your potential", "Revolutionize", "Seamless", "Cutting-edge", "Elevate".
- Stock-like emoji as icons, decorative emoji in headings.
- Random spacing values (13px, 19px, 27px) and five different font sizes with no scale.
- Cards with identical filler text, fake testimonials, fake logos, fake statistics ("10,000+ users").
- Animations everywhere: bouncing, floating, fade-in on every element, long durations.
- Low contrast grey text on white, tiny text, no focus states.
- Layout that only works at one width.

Right:
- One accent color plus neutrals. Contrast checked (4.5:1 for body text).
- One type scale (for example 0.875, 1, 1.25, 1.75, 2.5 rem) and at most two font families.
- One spacing scale (0.25, 0.5, 1, 1.5, 2, 3 rem) used everywhere.
- A clear hierarchy: one thing is biggest, one primary action per section. Vary layout between sections; not everything centered.
- Content is the real content. If you do not have it, say so and mark what the owner must replace. Never fake clients, numbers, quotes, or logos.
- Motion is small and purposeful: `transform`/`opacity`, 150 to 300 ms, disabled under `prefers-reduced-motion`.
- Check 360 / 768 / 1280 px width and actually look at the page.

## 3. Slop in writing (copy, UI text, README, reports)

Slop phrases and habits (never write these):
- Openers and closers: "Certainly!", "Great question!", "I hope this helps", "In today's fast-paced world", "In conclusion", "Let's dive in".
- Hype words: powerful, seamless, robust, cutting-edge, revolutionary, game-changing, leverage, unlock, elevate, delve, tapestry, landscape, comprehensive, holistic.
- Padding: restating the question, announcing what you will do before doing it, summarizing what you just said, three adjectives where one fact would do.
- Fake structure: bullet walls of one-word fragments, headings over a single sentence, emoji bullets, checkbox walls of green ticks.
- Empty claims: "fully tested", "production-ready", "best practices followed", "works perfectly" without evidence.
- Fake specificity: invented statistics, invented quotes, invented sources.
- Tone: over-apologizing, over-enthusiastic, flattering the reader.

Wrong:
```
Great news! I've successfully built a powerful, seamless and fully-responsive portfolio that leverages cutting-edge web technologies! All tests passed and everything works perfectly. Let me know if you need anything else!
```
Right:
```
Created index.html, css/styles.css, js/app.js.
Checked: opened the page at 360 px and 1280 px, no horizontal scroll, 0 console errors, flipping a card works.
Not checked: contact form (no backend exists).
The owner must provide: real project descriptions and photo.
```

Wrong UI copy: "Welcome to our amazing platform! Unlock your full potential with our seamless experience."
Right UI copy (specific, plain, Indonesian when the UI is Indonesian): "Pilih materi, balik kartu untuk melihat artinya, lalu uji dengan kuis."

## 4. Slop in process

- Saying "done" without running anything.
- Listing green ticks instead of showing a command and its output.
- Adding features nobody asked for ("while I was here I also added dark mode").
- Rewriting working code to match your own taste.
- Leaving servers, temp files, or open todos behind.
- Inventing a requirement, a name, or a result to fill a gap (see Rule zero in `safety.md`).

## 5. How to fix slop when you notice it
1. Delete first. Remove the filler, the dead code, the decoration, the repeated sentence.
2. Replace generic with specific: real names, real numbers you measured, real content.
3. Replace claims with evidence: a command, an output, a screenshot, a file path.
4. Re-run the check. Report what is still unverified.
5. If you do not have the real content, leave the gap visible and report it. A visible gap is honest; a filled-in fake is slop.
