# Browser work (opening pages, clicking, checking sites)

Applies when you must open a page, test a website, fill a form, log in, scrape, or look at how a page really renders. You use the `eval` tool with the `browser` helper (JavaScript cell). Static text of a page or file: use `read` instead, it is faster.

## Basic loop
1. Open a tab with a name. You MUST open a tab before any other browser call.
2. `observe()` to see the interactive elements. Use screenshots only to confirm how it looks.
3. Act (`click`, `fill`, `type`, `press`, `select`), then WAIT for the result (`waitForText`, `waitForUrl`, `waitForSelector`). Never wait with a fixed sleep.
4. After any navigation or re-render, element ids from earlier `observe()` are invalid: observe again, then act in the same cell.
5. Read `console()` / `errors()` for page errors. They return `{entries, nextSeq, dropped}`; read `.entries`.
6. Close the tab when done.

```javascript
const tab = await browser.open({ name: "site", url: "http://localhost:8010", viewport: { width: 360, height: 800 } });
const observed = await tab.observe();
await tab.click("#flashcard");
await tab.waitForSelector("#flashcard.is-flipped");
const errors = (await tab.errors()).entries;
await tab.screenshot();
await tab.close();
return { errors };
```

## Choosing which browser
- Default: it picks one for you. As a subagent you do NOT get the user's own Chrome unless you pass `app: "relay"`.
- Testing your own local page: default is fine (`app: "own"` is the safe explicit choice).
- Needs the user's logged-in session (their accounts): only when the task says so, `app: "relay"`.
- A page misbehaves (DRM video, speech): reopen with `app: "chromium"`.

## Rules for the user's real browser (relay) - strict
- It is the user's real, logged-in browser. Sites treat your actions as the user's actions.
- `target` borrows an existing tab of the user. NEVER navigate (`goto`, `url`) a borrowed tab unless the user clearly asked. Do not close it.
- Never click payment, delete, send, or post buttons on the user's accounts unless the task explicitly says to.
- Never read, copy, or print cookies, tokens, or passwords from the user's session into files or messages.

## Honesty rules (critical)
- Report a step as done ONLY when the page did it. Show what you observed (text, URL, element state).
- NEVER change the page with scripts to make a step look done: do not insert buttons, write app state, or unhide elements to pass your own test.
- If a step cannot be done through the page (broken button, missing element), report that exactly; the bug itself is the finding.
- Captcha, login walls, 2FA: stop and report what is needed. Do not try to bypass.

## Testing a web page you built
Check at 360 px and 1280 px width: no horizontal scroll (`document.documentElement.scrollWidth <= window.innerWidth`), `errors()` empty, the main actions work by actually clicking them (flip a card, answer a quiz, submit a form), keyboard works (`press("Tab")`, `press("Enter")`). A screenshot alone is not a test.

## Cleanup
- `tab.close()` for every tab you opened. `browser.close({ all: true })` closes only your own tabs.
- Stop any local server you started for the test and confirm the port is free.
