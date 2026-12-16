# Lessons from real audits (append only, newest last)

Each lesson: what went wrong, why it matters, wrong versus right.

## 2026-11-25: English vocabulary site (two workers)

### Lesson 1: `getElementById` takes no `#`
Wrong:
```js
document.getElementById("#quiz-next").disabled = true;
document.getElementById("#flashcard")?.addEventListener("click", handler);
```
Result: `null`. The first line throws a TypeError at load; the `?.` lines silently attach nothing. The whole site is dead and `node --check` still passes.
Right:
```js
document.getElementById("quiz-next").disabled = true;
document.querySelector("#flashcard")?.addEventListener("click", handler);
```

### Lesson 2: a checkmark list is not proof
Wrong report: "DOM contract honored" with `node --check` OK.
Right report: the command you ran, what you saw (page loaded, clicking a lesson rendered 8 cards, a correct answer added `.is-correct`, console had 0 errors), and what you could not test.

### Lesson 3: do not silently change a contract
The spec said `#flashcard` is a `<button>`. Wrong: `<div role="button" tabindex="0">`. Right: `<button type="button" id="flashcard">`, or report that the spec cannot work.

### Lesson 4: never ship a feature that can never appear
Wrong: `<section id="quiz-area" hidden>` with nobody removing `hidden`. Right: no `hidden`, or make sure the code that removes it exists and is listed in the contract.

### Lesson 5: stop what you started
Wrong: leaving `python -m http.server 8010` running after the report. Right: stop it and confirm the port is free.

### Lesson 6: state belongs in one scoped object
Wrong: `window.activeLessonIndex`, `window.quizScore`. Right: one `const state = { lessonIndex: 0, cardIndex: 0, score: 0 }` inside an IIFE or module.

### Lesson 7: data must come from where the spec says
Spec: quiz distractors are other words of the same lesson. Wrong: inventing a `quizDistractors` field with tangled fallback logic. Right: `shuffle(lesson.words.filter(w => w !== correct)).slice(0, 3)`.

### Lesson 8: shuffle correctly
Wrong: `array.sort(() => Math.random() - 0.5)`. Right:
```js
const shuffle = (items) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
```

### Lesson 9: respect the UI language
Spec: Indonesian UI. Wrong: `What is "Hello" in Indonesian?`. Right: `Apa arti "Hello" dalam bahasa Indonesia?`.

### Lesson 10: readable data files
Wrong: all lessons on one line of 1000+ characters. Right: one word object per line, 2-space indent.

## Rule zero cases (never fabricate, never hallucinate)

### Lesson 11: invented results
Wrong: report says "Verified: contract compliance, all checks pass" when only `ls` ran. Right: list the exact commands run and their real output; list everything else as not verified.

### Lesson 12: invented tool limits
Wrong: "I cannot update todos through the API" when the `todo` tool exists. Right: read the tool list and `qwen-harness.md`; the `todo` tool with `op` `done` does it.

### Lesson 13: faked actions
Wrong: `print("Todo removed (if existed)")` presented as a deletion. A print statement changes nothing. Right: call the real tool, then check the real state with `todo` op `view`.

### Lesson 14: invented names
Wrong: using a field, function, flag, or element id that no file in the project defines (for example a `quizDistractors` field nobody asked for). Right: use only names from the spec or files you read; if a name is missing, report it.

## 2026-11-25: audit 2 of the same site (after one revision)

What improved after the harness was read: real browser proof (load, flip, correct answer, score), server stopped by PID with port confirmed free, every numbered finding answered, honest UNTESTED list. Keep doing exactly this.

### Lesson 15: rewriting into an old style
The rules say ES2020, `const`/`let`, never `var`. The revision rewrote the whole file with `var` and `function () {}` callbacks.
Wrong:
```js
var state = { activeLessonIndex: 0 };
var others = words.filter(function (w, i) { return i !== currentIndex; });
```
Right:
```js
const state = { activeLessonIndex: 0 };
const others = words.filter((_, index) => index !== currentIndex);
```
Before reporting, search your own files for `var ` and fix every hit.

### Lesson 16: report details must match the files
The report said "data/lessons.js uses innerHTML" when the `innerHTML = ""` lines are in js/app.js. Small, but it is a false statement. Name files from what you read, not from memory. To clear a container use `element.replaceChildren()`, no `innerHTML` at all.

### Lesson 17: keep formatting intact when editing
After changing `<div id="flashcard">` to a button, the line lost its indentation. After any edit, the surrounding block must keep the file's indentation. Also give every non-submit button `type="button"`.

### Lesson 18: questions need a prompt in the UI language
The quiz showed only `Hello` as the question. A bare word is not a question. Right: `Apa arti "Hello"?` in Indonesian, as the spec's UI language.
