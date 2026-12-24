// Records docs/demo-review-page.html (made-up data) being answered, copied and pasted.
//
//   npm install && npx playwright install chromium
//   node scripts/record_demo.cjs /tmp/rec
//   ffmpeg -ss 1 -i /tmp/rec/*.webm -vf "fps=8,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" docs/demo-recording.gif
//
// The copied message reaches the reply box by a real paste; the script stops if it differs.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const repo = path.join(__dirname, "..");
const out = process.argv[2];
if (!out) { console.error("usage: node scripts/record_demo.cjs <folder for the video>"); process.exit(2); }
const html = fs.readFileSync(path.join(repo, "docs/demo-review-page.html"));
const W = 900, H = 620;
(async () => {
  const server = http.createServer((q, r) => { r.setHeader("content-type", "text/html; charset=utf-8"); r.end(html); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: out, size: { width: W, height: H } } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  // Headless browsers draw no pointer, so draw one that follows the real mouse events.
  await context.addInitScript(() => addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.style.cssText = "position:fixed;z-index:99999;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(255,200,0,.75);border:2px solid #fff;pointer-events:none;left:-40px;top:-40px;transition:transform .12s";
    document.body.appendChild(dot);
    addEventListener("mousemove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => (dot.style.transform = "scale(.6)"), true);
    addEventListener("mouseup", () => (dot.style.transform = ""), true);
  }));
  const page = await context.newPage();
  const started = Date.now();
  await page.goto(origin);
  const wait = (ms) => page.waitForTimeout(ms);
  const scrollTo = async (sel, gap = 90) => {
    await page.evaluate(([sel, gap]) => window.scrollTo({ top: document.querySelector(sel).closest(".card, article, section, div").getBoundingClientRect().top + scrollY - gap, behavior: "smooth" }), [sel, gap]);
    await wait(700);
  };
  const click = async (sel) => {
    const box = await page.locator(sel).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
    await wait(250);
    await page.mouse.down(); await page.mouse.up();
    await wait(600);
  };
  await wait(2000);
  await scrollTo('.fb[data-id="d-legacy-checkout"]', 200);
  await click('.fb[data-id="d-legacy-checkout"] .chip[data-v="keep-fix"]');
  await scrollTo('.fb[data-id="d-ab-variant"]', 200);
  await click('.fb[data-id="d-ab-variant"] .chip[data-v="extend"]');
  await click('.fb[data-id="d-ab-variant"] .fb-note');
  await page.keyboard.type("Run it through the freeze, then decide.", { delay: 40 });
  await wait(500);
  await scrollTo('.fb[data-id="b-export-csv"]', 220);
  await click('.fb[data-id="b-export-csv"] .chip[data-v="go"]');
  await click("#copyBtn");
  await wait(1200);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  // A stand-in for the reply the reviewer writes. The text arrives by a real paste, not typed by this script.
  await page.evaluate(() => {
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;z-index:9999;inset:24px 40px;background:#fff;color:#111;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.6);padding:16px;display:flex;flex-direction:column;gap:8px;font:15px system-ui,sans-serif";
    box.innerHTML = '<b>Reply: paste the copied message here</b><textarea id="reply" style="flex:1;font:13px/1.45 ui-monospace,Menlo,monospace;border:1px solid #bbb;border-radius:8px;padding:10px;color:#111;background:#fff;resize:none"></textarea>';
    document.body.appendChild(box);
  });
  await click("#reply");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+V" : "Control+V");
  await wait(300);
  const pasted = await page.locator("#reply").inputValue();
  if (!copied || pasted !== copied) throw new Error(`paste did not bring the copied text (${pasted.length} of ${copied.length} characters)`);
  await page.locator("#reply").evaluate((t) => (t.scrollTop = 0));
  await wait(3500);
  console.log("seconds:", (Date.now() - started) / 1000);
  console.log(pasted);
  const video = page.video();
  await context.close();
  console.log("video:", await video.path());
  await browser.close(); server.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
