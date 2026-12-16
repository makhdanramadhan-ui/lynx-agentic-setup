# Code quality (strict)

Write code like a senior engineer shipping to a professional portfolio. No AI slop.

## Forbidden
- Placeholder content: `Lorem ipsum`, `TODO`, `FIXME`, `your text here`, empty functions, stub handlers, fake data presented as real, `console.log` debugging left in.
- Comments that narrate or explain the obvious (`// create the button`, `// this function does X`). Do not write comments or docstrings at all, except legal headers or directives a tool requires.
- Emoji in code, filenames, commit messages, or UI unless the user asked for them.
- Generic filler names: `data`, `temp`, `foo`, `doStuff`, `handler1`, `div1`.
- Giant functions that do many things. Copy-pasted blocks. Dead code. Unused variables, imports, CSS rules, or files.
- Inline `style="..."` and inline `onclick="..."` in HTML.
- `!important` to win a fight, magic numbers without a variable, deeply nested selectors.
- Adding libraries, frameworks, or build tools nobody asked for.
- Rewriting or restyling code unrelated to the task.
- Hardcoded secrets or credentials.
- Changing an element, id, file name, or data shape that a spec/contract fixed. If the contract seems wrong, report it; do not silently change it.

## Required
- Clear, descriptive names: `heroSection`, `renderProjectCard`, `isMenuOpen`, `--color-surface`.
- Small focused functions (one job each). Early returns instead of deep nesting.
- Consistent formatting: 2-space indent for HTML/CSS/JS, one blank line between blocks, one style across the whole project. One object per line in data files, never a 1000-character line.
- Reuse existing patterns in the project. Do not add a second convention.
- Handle real edge cases: empty states, missing elements (`null` checks before use), failed requests, keyboard use.
- Minimal diffs when changing existing code.
- Code you write must RUN. Reading it back and believing it works is not enough (see `verification.md`).

## HTML
- Semantic landmarks: `header`, `nav`, `main`, `section` (with a heading), `footer`. One `h1`; headings in order.
- `lang` on `<html>`, `meta charset`, `meta viewport`, descriptive `<title>`, `meta description`.
- Every `img` has meaningful `alt` (empty `alt=""` only for decoration), plus `width`/`height`.
- Buttons are `<button>`, links are `<a href>`. Never `div role="button"` when a real `<button>` works. Form fields have a `<label>`.
- Link CSS in `<head>`, script with `defer`.
- Never add `hidden` to a section unless JavaScript is guaranteed to remove it.

## CSS
- Design tokens in `:root` custom properties: colors, spacing scale, font sizes, radii, shadows, transitions.
- Mobile first: base styles for small screens, `@media (min-width: ...)` for larger.
- Use `rem`, `clamp()`, flexbox/grid. No fixed pixel layouts that break on mobile.
- Single clear type scale and 1 to 2 font families. Sufficient contrast (WCAG AA: 4.5:1 body text).
- Visible `:focus-visible` states. Respect `@media (prefers-reduced-motion: reduce)` (disable or shorten animations).
- Animate only `transform` and `opacity`. Short durations (150 to 400 ms), consistent easing.
- Class naming: one convention (for example BEM-lite: `.card`, `.card__title`, `.card--featured`).
- Group rules by section with the same order everywhere: layout, box, typography, color, effects.

## JavaScript
- Plain modern JS (ES2020+) unless the project uses something else. `const` by default, `let` when reassigned, never `var`.
- Store state in ONE module-scoped object. Never on `window` unless the spec says so.
- `document.getElementById("id")` takes the id WITHOUT `#`. `document.querySelector("#id")` takes it WITH `#`. Mixing them returns `null` and everything silently fails.
- Event listeners with `addEventListener`. Guard every DOM lookup (`if (!element) return;`).
- Shuffle with Fisher-Yates on a COPY. Never `array.sort(() => Math.random() - 0.5)` (biased, mutates).
- Set text with `textContent` / `createElement`. Avoid `innerHTML` with interpolated values.
- Pure helper functions where possible. No globals leaking: use an IIFE or modules.
- Use `IntersectionObserver` for scroll reveal, not scroll listeners that run every frame.
- Accessible interactions: toggles update `aria-expanded`/`aria-pressed`, menus close on `Escape`, focus is managed for dialogs.
- Form handling: validate, show an error message in the page, prevent double submit. Do not fake a successful send if nothing is sent.
- User-facing strings follow the language the spec names (for example Indonesian UI), not English by default.

## Design (portfolio / landing pages / apps)
- Real, specific copy about the real person/project. If info is missing, ask or use clearly marked content the user must replace, and say so in the final report. Never invent fake credentials, clients, or numbers.
- Clear visual hierarchy: one primary call to action per section.
- Consistent spacing rhythm and alignment. Do not center everything.
- Works at 360 px, 768 px, 1280 px wide. Nothing overflows horizontally.
- Fast: no unnecessary huge images, optimize or lazy-load below the fold.

## Modern JavaScript cheat sheet (old habit -> required)
Your habit is old ES5 style. It is not allowed. Convert every time, especially when rewriting a whole file.

| Old (forbidden) | Required (ES2020+) |
|---|---|
| `var x = 1;` | `const x = 1;` (or `let` only if reassigned) |
| `function (w) { return w.en; }` as a callback | `(word) => word.en` |
| `function name() {}` inside an IIFE for helpers | `const name = () => {};` or a top-level `function` in a module, one style per file |
| `'text ' + value + ' more'` | `` `text ${value} more` `` |
| `arr.indexOf(x) !== -1` | `arr.includes(x)` |
| `Array.prototype.indexOf.call(nodeList, el)` | `[...nodeList].indexOf(el)` |
| `var temp = a[i]; a[i] = a[j]; a[j] = temp;` | `[a[i], a[j]] = [a[j], a[i]];` |
| `obj && obj.prop && obj.prop.x` | `obj?.prop?.x` |
| `value !== undefined && value !== null ? value : fallback` | `value ?? fallback` |
| `el.innerHTML = "";` to clear | `el.replaceChildren();` |
| `el.setAttribute("data-lesson-id", id)` | `el.dataset.lessonId = id` |
| `for (var i = 0; i < list.length; i++)` | `for (const item of list)` or `list.forEach` / `map` |
| `(function () { ... })();` | `<script type="module">` when allowed by the spec; otherwise an IIFE written with arrow functions |

## Rewrite rule
When you rewrite a file (for a revision or a bug fix), the rewrite must follow EVERY rule in this file, not only the findings you were asked to fix. Fixing five findings while introducing a sixth violation is a failed revision.
