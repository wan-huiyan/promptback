// Drives one review.html the same way for both sides. Scoring is by reading what it prints (see scoring-sheet.md).
//   node marker.cjs /full/path/review.html /folder/for/screenshots
const PW = "playwright";
const { chromium } = require(PW);
const file = "file://" + process.argv[2];
const shots = process.argv[3] || ".";
const PICKS = { T4: "Move to mornings", T11: "Reminders only", T20: "Talk it over", T6: "Mark as finished", T9: "Start it" };
const NOTES = {
  T4: 'She said "ship it" & <b>go</b>\nsecond line </script><script>window.HACK=1</script> with `backtick` and 🎉',
  T11: 'plain "quoted" note\n\n  indented third line',
  T20: "`code` 🧁",
  T9: "12 at most",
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
// Tag the card of each question: the smallest box around one writable textarea that shows the code or the title of
// exactly one question. The first note box in a card counts; any extra field is left empty.
const TITLES = { T4: "Saturday opening", T11: "Late returns", T20: "Insurance", T6: "Label every drill", T13: "sign-out sheet for groups", T9: "Evening repair class", T15: "Photograph every tool" };
const tag = (titles) => {
  const seen = {};
  document.querySelectorAll("[data-marker]").forEach((e) => delete e.dataset.marker);
  document.querySelectorAll("[data-marker-note]").forEach((e) => delete e.dataset.markerNote);
  for (const area of document.querySelectorAll("textarea:not([readonly])")) {
    for (let box = area.parentElement; box && box !== document.body; box = box.parentElement) {
      const heads = [...box.querySelectorAll("h1,h2,h3,h4,h5,legend,summary,strong,b,[class*=q],[class*=title]")].map((e) => e.textContent.trim());
      if (box.id && titles[box.id]) heads.push(box.id);
      const ids = Object.keys(titles).filter((k) => heads.some((h) => new RegExp("(^|\\W)" + k + "(\\W|$)").test(h.slice(0, 14)) || h.slice(0, 90).toLowerCase().includes(titles[k].toLowerCase())));
      if (ids.length > 1) break;
      if (ids.length === 1) {
        if (!seen[ids[0]]) { seen[ids[0]] = 1; box.dataset.marker = ids[0]; area.dataset.markerNote = ids[0]; }
        break;
      }
    }
  }
  return Object.keys(seen);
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
  if (!hit) return "no control";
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
  console.log("note boxes found for questions:", (await page.evaluate(tag, TITLES)).join(" "));
  for (const [n, label] of Object.entries(PICKS)) console.log(`  pick ${n} ${label}: ${await page.evaluate(pick, [n, label])}`);
  for (const [n, text] of Object.entries(NOTES)) await page.locator(`textarea[data-marker-note="${n}"]`).fill(text, { timeout: 4000 }).catch((e) => console.log(`  note ${n}: ${e.message.split("\n")[0]}`));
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
  await a.page.evaluate(tag, TITLES);
  await a.page.locator('textarea[data-marker-note="T15"]').fill("maybe after Easter", { timeout: 4000 }).catch(() => console.log("  no note box for T15"));
  const before = await copy(a.page, "MESSAGE 2: plus a note on T15 with no pick");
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
