// Drives one review.html the same way for both sides. Scoring is by reading what it prints (see scoring-sheet.md).
//   node marker.cjs /full/path/review.html /folder/for/screenshots
const PW = "playwright";
const { chromium } = require(PW);
const file = "file://" + process.argv[2];
const shots = process.argv[3] || ".";
const PICKS = { 18: "Delete / unlink legacy", 42: "Extend the test 2 weeks", 57: "Discuss", 23: "Close", 31: "Go" };
const NOTES = {
  18: 'She said "ship it" & <b>go</b>\nsecond line </script><script>window.HACK=1</script> with `backtick` and 🎉',
  42: 'plain "quoted" note\n\n  indented third line',
  57: "`code` 🧁",
  31: "cap at 10k",
};
const STAND_IN = (mode) => {
  window.__copied = [];
  const write = (t) => { if (mode === "blocked") return Promise.reject(new Error("blocked")); window.__copied.push(t); return Promise.resolve(); };
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: write } });
  document.execCommand = (cmd) => {
    if (cmd !== "copy" || mode === "blocked") return false;
    const a = document.activeElement;
    window.__copied.push(a && "value" in a ? a.value.slice(a.selectionStart, a.selectionEnd) : String(getSelection()));
    return true;
  };
};
// Tag the card of question #n: the smallest box around one writable textarea that names #n and no other question.
const tag = () => {
  for (const area of document.querySelectorAll("textarea:not([readonly])")) {
    const own = (area.id + " " + area.name).match(/(18|42|57|23|36|31|44)\b/);  // adapted copy: the field's own id names the question
    if (own) { let b = area; while (b && !b.querySelector("input[type=radio]")) b = b.parentElement; if (b) { b.dataset.marker = own[1]; area.dataset.note = own[1]; continue; } }
    let box = area;
    while (box && box !== document.body) {
      const h = [...box.querySelectorAll("h1,h2,h3,h4,h5,legend,summary,strong,b,[class*=q],[class*=title]")]
        .map((e) => e.textContent.match(/#(18|42|57|23|36|31|44)\b/)).find(Boolean);
      if (h) { box.dataset.marker = h[1]; area.dataset.note = h[1]; break; }
      box = box.parentElement;
    }
  }
  return [...document.querySelectorAll("[data-note]")].map((e) => e.dataset.note);
};
const pick = ([n, label]) => {
  const bare = (s) => s.replace(/[^\p{L}\p{N}\/ ]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const want = bare(label);
  const card = document.querySelector(`[data-marker="${n}"]`);
  if (!card) return "no card";
  for (const s of card.querySelectorAll("select")) {
    const o = [...s.options].find((o) => bare(o.textContent).startsWith(want));
    if (o) { s.value = o.value; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); return "select"; }
  }
  const controls = [...card.querySelectorAll("button,label,[role=radio],[role=button]")];
  const hit = controls.find((c) => bare(c.textContent) === want) || controls.find((c) => bare(c.textContent).startsWith(want + " "));
  if (!hit) {  // adapted copy: the label was reworded, so take the choice by its place in the questions file
    const at = { 18: 0, 42: 1, 57: 3, 23: 0, 31: 0 }[n], r = card.querySelectorAll("input[type=radio]")[at];
    if (!r) return "no control";
    r.click();
    return `clicked by position: "${(r.closest("label") || r.parentElement).textContent.trim().slice(0, 60)}"`;
  }
  hit.click();
  return "clicked";
};
async function open(browser, mode, width) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  await context.addInitScript(STAND_IN, mode);
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push("page error: " + e.message));
  page.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text()));
  page.on("request", (r) => /^https?:/.test(r.url()) && problems.push("request: " + r.url()));
  page.on("dialog", (d) => { problems.push("dialog: " + d.message()); d.dismiss(); });
  await page.goto(file);
  return { context, page, problems };
}
async function answer(page) {
  console.log("note boxes found for questions:", (await page.evaluate(tag)).join(" "));
  for (const [n, label] of Object.entries(PICKS)) console.log(`  pick #${n} ${label}: ${await page.evaluate(pick, [n, label])}`);
  for (const [n, text] of Object.entries(NOTES)) await page.locator(`textarea[data-note="${n}"]`).fill(text).catch((e) => console.log(`  note #${n}: ${e.message.split("\n")[0]}`));
}
async function copy(page, title) {
  await page.getByRole("button", { name: /copy/i }).first().click();
  await page.waitForTimeout(300);
  const got = await page.evaluate(() => window.__copied.at(-1));
  console.log(`\n===== ${title} =====\n${got ?? "(nothing reached the clipboard)"}\n===== end =====`);
  return got;
}
(async () => {
  const browser = await chromium.launch();
  const a = await open(browser, "ok", 1280);
  await answer(a.page);
  await copy(a.page, "MESSAGE 1: five picks, four notes");
  await a.page.screenshot({ path: shots + "/desktop.png", fullPage: true });
  await a.page.evaluate(tag);
  await a.page.locator('textarea[data-note="44"]').fill("maybe after the holidays").catch(() => console.log("  no note box for #44"));
  const before = await copy(a.page, "MESSAGE 2: plus a note on #44 with no pick");
  console.log("script in a note ran:", await a.page.evaluate(() => window.HACK === 1));
  await a.page.reload();
  const after = await copy(a.page, "MESSAGE 3: after reload");
  console.log("message unchanged by reload:", before === after);

  const b = await open(browser, "blocked", 1280);
  await answer(b.page);
  await b.page.getByRole("button", { name: /copy/i }).first().click();
  await b.page.waitForTimeout(500);
  await b.page.screenshot({ path: shots + "/blocked.png" });
  console.log("blocked copy: page text now says:", (await b.page.locator("body").innerText()).split("\n").filter((l) => /cop(y|ied)/i.test(l)).slice(0, 8));

  const c = await open(browser, "ok", 390);
  await answer(c.page);
  console.log("phone width: page is", await c.page.evaluate(() => document.documentElement.scrollWidth), "px wide in a 390px window");
  await c.page.screenshot({ path: shots + "/phone.png", fullPage: true });

  const d = await open(browser, "ok", 1280);
  let reached = null;
  for (let i = 0; i < 40 && !reached; i++) {
    await d.page.keyboard.press("Tab");
    reached = await d.page.evaluate(() => { const e = document.activeElement; return e && (e.matches("input[type=radio],input[type=checkbox],select,[aria-pressed],[role=radio]")) ? e.outerHTML.slice(0, 90) : null; });
  }
  await d.page.keyboard.press("Space");
  console.log("keyboard: first answer control reached by Tab:", reached);
  await copy(d.page, "MESSAGE 4: one pick made with the keyboard only");
  console.log("\nproblems (errors, outside requests, dialogs):", [...a.problems, ...b.problems, ...c.problems, ...d.problems]);
  await browser.close();
})().catch((e) => { console.error("could not check:", e.message); process.exit(3); });
