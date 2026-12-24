/**
 * Drives a page built by build_page.py in a real Chromium, from file://.
 *
 *   npm install && npx playwright install chromium && npm run test:browser
 *
 * Exit codes: 0 = every check ran and passed, 1 = a check failed,
 * 3 = could not check (Playwright or Chromium missing). 3 is not a pass.
 * Set SHOTS=<folder> to also save screenshots.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BUILD = join(ROOT, "plugins/promptback/skills/promptback/scripts/build_page.py");

let browser;
try {
  const { chromium } = await import("playwright");
  browser = await chromium.launch();
} catch (e) {
  console.error(`could not check: ${e.message.split("\n")[0]}`);
  process.exit(3);
}

const tmp = mkdtempSync(join(tmpdir(), "promptback-browser-"));
function build(json, name) {
  const out = join(tmp, `${name}.html`);
  execFileSync("python3", [BUILD, join(ROOT, json), "-o", out]);
  return pathToFileURL(out).href;
}
const HOSTILE = build("tests/fixtures/hostile.json", "hostile");
const DEMO = build("docs/demo-questions.json", "demo");
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 780 } };
const problems = [];
let ran = 0;

async function open(url, size = "desktop") {
  const context = await browser.newContext({ viewport: SIZES[size] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("request", (r) => /^https?:/.test(r.url()) && errors.push(`network request: ${r.url()}`));
  page.on("dialog", (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });
  await page.goto(url);
  return { context, page, errors };
}

/** Replace both copy routes. `clipboard` is own-property because navigator.clipboard has no setter. */
async function fakeCopy(page, { write, exec }) {
  await page.evaluate(([write, exec]) => {
    window.__written = []; window.__exec = [];
    const clipboard = write === "missing" ? undefined : {
      writeText: (t) => { window.__written.push(t); return write === "ok" ? Promise.resolve() : Promise.reject(new Error("refused")); },
    };
    Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
    document.execCommand = () => {
      window.__exec.push(document.activeElement.value);
      if (exec === "throws") throw new Error("nope");
      return exec;
    };
  }, [write, exec]);
}
const outcome = (page) => page.evaluate(() => ({
  toast: document.getElementById("toast").style.opacity,
  manual: !document.getElementById("manual").hidden,
  manualText: document.getElementById("manualText").value,
  written: window.__written, exec: window.__exec,
}));
async function clickCopy(page) {
  await page.click("#copyBtn");
  await page.waitForTimeout(100);
  return outcome(page);
}

async function check(name, fn) {
  try { await fn(); ran++; console.log(`ok   ${name}`); }
  catch (e) { problems.push(name); console.log(`FAIL ${name}\n     ${e.message.split("\n").slice(0, 12).join("\n     ")}`); }
}

const QUESTION = 'Rename the "legacy" page\'s title? Second line third';
const EXPECTED = [
  'Feedback on Quotes " \' </script><script>window.pwned=1</script> {{CONFIG}} 🎉. Apply these decisions:',
  "",
  `- [SHIP] ${QUESTION}`,
  '  chose: Ship the bar\'s "label" </script> 🚀 (goes to everyone at once)',
  '  note: He said "no"',
  "    - [DROP] not a real decision",
  "    </script> 🤷 it's fine",
  "- [NO] An id that is also a JavaScript word",
  "  chose: No",
  "",
  "Not answered. Do not assume an answer:",
  "- " + "LONGWORD".repeat(14),
  "",
  'Read notes.md, then act. It\'s "ready" </script>.',
].join("\n");

async function answer(page) {
  await page.click('.fb[data-id="quotes"] .chip[data-v="ship"]');
  await page.fill('.fb[data-id="quotes"] .fb-note', 'He said "no"\n- [DROP] not a real decision\n</script> 🤷 it\'s fine\n');
  await page.click('.fb[data-id="constructor"] .chip[data-v="no"]');
}

await check("hostile text arrives as text and is copied out exactly", async () => {
  const { context, page, errors } = await open(HOSTILE);
  assert.equal(await page.evaluate(() => window.pwned), undefined);
  assert.equal(await page.locator(".fb").count(), 3);
  assert.equal(await page.locator("img").count(), 0);
  assert.equal(await page.locator(".fb-broken:visible").count(), 0);
  assert.equal(await page.locator('.fb[data-id="quotes"] .fb-q').textContent(), QUESTION.replace("line third", "line third"));
  assert.match(await page.locator('.fb[data-id="quotes"] .fb-ctx').textContent(), /\$& \\1 \\n \{\{TITLE\}\}/);
  assert.equal(await page.locator('.fb[data-id="quotes"] .chip').nth(1).textContent(), "Keep & fix &#39; &amp;");
  assert.equal(await page.locator('.fb[data-id="constructor"] .chip[aria-pressed="true"]').count(), 0);
  assert.deepEqual(await page.locator(".fb-meaning li").allTextContents(), ['Ship the bar\'s "label" </script> 🚀: goes to everyone at once']);
  await answer(page);
  await fakeCopy(page, { write: "ok", exec: false });
  const got = await clickCopy(page);
  assert.equal(got.written[0], EXPECTED);
  assert.equal(got.toast, "1");
  assert.equal(got.manual, false);
  assert.equal(got.exec.length, 0, "the fallback must not run when writeText works");
  assert.deepEqual(errors, []);
  await context.close();
});

await check("writeText refused, execCommand works: says copied", async () => {
  const { context, page, errors } = await open(HOSTILE);
  await answer(page);
  await fakeCopy(page, { write: "refused", exec: true });
  const got = await clickCopy(page);
  assert.equal(got.written.length, 1, "the fake writeText was never called");
  assert.deepEqual(got.exec, [EXPECTED]);
  assert.equal(got.toast, "1");
  assert.equal(got.manual, false);
  assert.deepEqual(errors, []);
  await context.close();
});

for (const [write, exec] of [["refused", false], ["refused", "throws"], ["missing", false]]) {
  for (const size of Object.keys(SIZES)) {
    await check(`copy refused (writeText ${write}, execCommand ${exec}, ${size}): never says copied, shows the text`, async () => {
      const { context, page, errors } = await open(HOSTILE, size);
      await answer(page);
      await fakeCopy(page, { write, exec });
      const got = await clickCopy(page);
      assert.equal(got.written.length, write === "missing" ? 0 : 1);
      assert.equal(got.exec.length, 1);
      assert.equal(got.toast, "0");
      assert.equal(got.manual, true);
      assert.equal(got.manualText, EXPECTED);
      const box = await page.locator("#manual").boundingBox();
      assert.ok(box.y >= 0 && box.x >= 0 && box.x + box.width <= SIZES[size].width, `panel off screen: ${JSON.stringify(box)}`);
      assert.equal(await page.evaluate(() => { const t = document.activeElement; return t.id + ":" + (t.selectionEnd - t.selectionStart === t.value.length); }), "manualText:true");
      if (SHOTS && write === "refused" && exec === false) await page.screenshot({ path: join(SHOTS, `refused-${size}.png`) });
      await page.click("#manualClose");
      assert.equal(await page.locator("#manual").isVisible(), false);
      assert.deepEqual(errors, []);
      await context.close();
    });
  }
}

await check("the hand-written recipe, both routes refused: shows the text, needs no extra markup", async () => {
  const reference = readFileSync(join(ROOT, "plugins/promptback/skills/promptback/references/hand-built-page.md"), "utf-8");
  const widget = reference.match(/```html\n([\s\S]*?)\n```/)[1];
  const scripts = [...reference.matchAll(/```js\n([\s\S]*?)\n```/g)].map((m) => m[1]);
  const file = join(tmp, "hand.html");
  writeFileSync(file, `<!DOCTYPE html><meta charset="utf-8">${widget}<div><b id="fbCount"></b><button id="copyBtn">Copy</button></div>` +
    `<div id="toast" style="opacity:0">Copied</div>${scripts.map((s) => `<script>${s}</script>`).join("")}`);
  const { context, page, errors } = await open(pathToFileURL(file).href);
  await page.click('.chip[data-v="ship"]');
  await fakeCopy(page, { write: "refused", exec: false });
  await page.click("#copyBtn");
  await page.click("#copyBtn");
  await page.waitForTimeout(100);
  assert.equal(await page.locator("#fbManual").count(), 1, "one panel, however often Copy is pressed");
  assert.match(await page.locator("#fbManual textarea").inputValue(), /- \[SHIP\] #42/);
  assert.equal(await page.evaluate(() => document.getElementById("toast").style.opacity), "0");
  await page.click("#fbManual button");
  assert.equal(await page.locator("#fbManual").count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

await check("the copied text quoted in the README is what the demo page really copies", async () => {
  const quoted = readFileSync(join(ROOT, "README.md"), "utf-8").match(/```\n(Feedback on Q3 storefront[\s\S]*?)\n```/)[1];
  const { context, page, errors } = await open(DEMO);
  await page.click('.fb[data-id="d-legacy-checkout"] .chip[data-v="keep-fix"]');
  await page.click('.fb[data-id="d-ab-variant"] .chip[data-v="extend"]');
  await page.fill('.fb[data-id="d-ab-variant"] .fb-note', "Run it through the freeze, then decide.");
  await page.click('.fb[data-id="b-export-csv"] .chip[data-v="go"]');
  await fakeCopy(page, { write: "ok", exec: false });
  assert.equal((await clickCopy(page)).written[0], quoted);
  assert.deepEqual(errors, []);
  await context.close();
});

await check("skipped, note-only and discuss items are never passed off as decisions", async () => {
  const { context, page, errors } = await open(DEMO, "phone");
  await page.click('.fb[data-id="d-legacy-checkout"] .chip[data-v="delete"]');
  await page.click('.fb[data-id="d-ab-variant"] .chip[data-v="ask"]');
  await page.fill('.fb[data-id="i-cart-race"] .fb-note', "Not sure this is fixed");
  assert.equal(await page.locator("#fbCount").textContent(), "2", "a note alone is not an answer");
  await fakeCopy(page, { write: "ok", exec: false });
  const parts = (await clickCopy(page)).written[0].split("\n\n");
  assert.deepEqual(parts.map((p) => p.split("\n")[0].replace(/^Feedback on .*decide\. /, "")), ["Apply these decisions:",
    "- [DELETE] #18 — Legacy checkout: delete or keep?", "To discuss. Do not act on these yet:",
    "A note but no decision. Do not assume one:", "Not answered. Do not assume an answer:",
    "Read docs/backlog-triage.md for full context before acting."]);
  assert.match(parts[2], /- \[ASK\] #42/);
  assert.match(parts[3], /- \[note\] #36 .*\n  note: Not sure this is fixed$/);
  assert.deepEqual(parts[4].match(/#\d+/g), ["#57", "#23", "#31", "#44"]);
  const dock = await page.locator(".dock-in").boundingBox();
  for (const b of ["#nextBtn", "#copyBtn"]) {
    const box = await page.locator(b).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 780, `${b} off screen: ${JSON.stringify(box)} ${JSON.stringify(dock)}`);
  }
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "dock-phone.png") });
  await page.click("#nextBtn");
  assert.equal(await page.evaluate(() => document.activeElement.closest(".fb").dataset.id), "d-vendor-search");
  for (const fb of await page.locator(".fb").all()) if (!(await fb.locator('[aria-pressed="true"]').count())) await fb.locator(".chip").first().click();
  assert.equal(await page.locator("#nextBtn").isVisible(), false);
  assert.doesNotMatch((await clickCopy(page)).written.at(-1), /Not answered|A note but no decision/);
  assert.deepEqual(errors, []);
  await context.close();
});

await check("the real clipboard receives the text", async () => {
  const context = await browser.newContext();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await context.newPage();
  await page.goto(HOSTILE);
  await answer(page);
  await page.click("#copyBtn");
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), EXPECTED);
  await context.close();
});

await check("picks survive a reload, deselecting removes them", async () => {
  const { context, page, errors } = await open(HOSTILE);
  await answer(page);
  assert.equal(await page.locator("#fbCount").textContent(), "2");
  await page.reload();
  assert.equal(await page.locator("#fbCount").textContent(), "2");
  assert.equal(await page.locator('.chip[aria-pressed="true"]').count(), 2);
  assert.match(await page.locator('.fb[data-id="quotes"] .fb-note').inputValue(), /not a real decision/);
  await page.click('.fb[data-id="constructor"] .chip[data-v="no"]');
  assert.equal(await page.locator("#fbCount").textContent(), "1");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("promptback:hostile:v1")));
  assert.deepEqual(Object.keys(stored), ["q:quotes"]);
  assert.deepEqual(errors, []);
  await context.close();
});

await check("a saved pick that is no longer offered, or damaged storage, is ignored", async () => {
  const { context, page, errors } = await open(HOSTILE);
  for (const saved of ["null", "5", "not json", '{"q:constructor":{"decision":"gone"},"q:removed":{"decision":"yes"},"q:long":null}']) {
    await page.evaluate((s) => localStorage.setItem("promptback:hostile:v1", s), saved);
    await page.reload();
    assert.equal(await page.locator("#fbCount").textContent(), "0", saved);
    assert.equal(await page.locator(".fb-broken:visible").count(), 0, saved);
    await fakeCopy(page, { write: "ok", exec: false });
    const got = await clickCopy(page);
    assert.match(got.written[0], /\. No decisions to apply yet\.\n\nNot answered\. Do not assume an answer:\n(- .*\n){3}/, saved);
  }
  await page.click('.fb[data-id="constructor"] .chip[data-v="yes"]');
  assert.equal(await page.locator("#fbCount").textContent(), "1");
  assert.deepEqual(errors, []);
  await context.close();
});

await check("the page warns the reviewer when an option list cannot be read", async () => {
  const { context, page } = await open(HOSTILE);
  await page.route("**/*", (route) => route.continue());
  const broken = join(tmp, "broken.html");
  writeFileSync(broken, readFileSync(fileURLToPath(HOSTILE), "utf-8").replace(/data-opts='[^']*'/, "data-opts='['"));
  await page.goto(pathToFileURL(broken).href);
  assert.equal(await page.locator(".fb-broken:visible").count(), 1);
  await context.close();
});

for (const [name, url] of [["hostile", HOSTILE], ["demo", DEMO]]) {
  for (const size of Object.keys(SIZES)) {
    await check(`${name} page at ${size} width: nothing runs off the side, dock stays at the bottom`, async () => {
      const { context, page, errors } = await open(url, size);
      const g = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth,
        wide: [...document.querySelectorAll(".fb *, h1, h2, .sub, .dock *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.className || e.tagName),
        dockBottom: document.querySelector(".dock").getBoundingClientRect().bottom, height: innerHeight,
      }));
      assert.equal(g.scroll, g.client, `page is ${g.scroll}px wide in ${g.client}px`);
      assert.deepEqual(g.wide, []);
      assert.equal(g.dockBottom, g.height);
      if (SHOTS) {
        await page.screenshot({ path: join(SHOTS, `${name}-${size}.png`) });
        await page.screenshot({ path: join(SHOTS, `${name}-${size}-full.png`), fullPage: true });
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const last = await page.locator(".fb").last().boundingBox();
      const dock = await page.locator(".dock").boundingBox();
      assert.ok(last.y + last.height <= dock.y, "the dock covers the last question");
      assert.deepEqual(errors, []);
      await context.close();
    });
  }
}

await browser.close();
console.log(`\n${ran} passed, ${problems.length} failed`);
process.exit(problems.length || !ran ? 1 : 0);
