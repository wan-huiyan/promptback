/**
 * The build script: JSON of questions in, one HTML file out. No dependencies.
 * What the page does in a browser is checked by tests/browser/check_page.mjs.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = join(ROOT, "plugins/promptback/skills/promptback/scripts/build_page.py");
const tmp = mkdtempSync(join(tmpdir(), "promptback-build-"));
let n = 0;

function run(input) {
  const src = join(tmp, `in${++n}.json`);
  const out = join(tmp, `out${n}.html`);
  if (input !== undefined) writeFileSync(src, typeof input === "string" || Buffer.isBuffer(input) ? input : JSON.stringify(input));
  const r = spawnSync("python3", [BUILD, src, "-o", out], { encoding: "utf-8" });
  return { status: r.status, stderr: r.stderr, out, src, html: existsSync(out) ? readFileSync(out, "utf-8") : null };
}

const question = (over = {}) => ({ id: "q1", question: "Ship it?", choices: [["ship", "Ship"], ["wait", "Wait"]], ...over });
const review = (over = {}) => ({ id: "r", title: "Review", questions: [question()], ...over });

const unescape = (s) =>
  s.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
const config = (html) => JSON.parse(html.match(/<script type="application\/json" id="pb-config">([\s\S]*?)<\/script>/)[1]);

describe("a good file", () => {
  it("the committed demo page is a fresh build of its JSON", () => {
    const out = join(tmp, "demo.html");
    const r = spawnSync("python3", [BUILD, join(ROOT, "docs/demo-questions.json"), "-o", out], { encoding: "utf-8" });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(join(ROOT, "docs/demo-review-page.html"), "utf-8"), readFileSync(out, "utf-8"),
      "rebuild it: python3 plugins/promptback/skills/promptback/scripts/build_page.py docs/demo-questions.json -o docs/demo-review-page.html");
  });

  it("carries quotes, newlines, </script> and emoji as text", () => {
    const nasty = `a "b" 'c' </script><script>x()</script> <!-- &#39; & 🎉 {{CONFIG}} $& \\1`;
    const r = run(review({
      title: nasty, intro: nasty, closing: `${nasty}\nsecond line`,
      questions: [question({ question: `${nasty}\nnext`, context: nasty, badge: nasty, section: nasty,
        choices: [["ship", nasty, `${nasty}\nmore`]] })],
    }));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.html.match(/<\/script>/gi).length, 3, "only the page's own three script blocks may close");
    assert.equal(r.html.match(/<script/gi).length, 3);
    assert.equal(config(r.html).title, nasty);
    assert.equal(config(r.html).closing, `${nasty}\nsecond line`);
    assert.equal(unescape(r.html.match(/data-q="([^"]*)"/)[1]), `${nasty} next`);
    const opts = JSON.parse(unescape(r.html.match(/data-opts='([^']*)'/)[1]));
    assert.deepEqual(opts, [["ship", nasty, `${nasty} more`]]);
  });

  it("names the storage key from the id and version, so two reviews do not share picks", () => {
    assert.equal(config(run(review()).html).key, "promptback:r:v1");
    assert.equal(config(run(review({ id: "other", version: 3 })).html).key, "promptback:other:v3");
  });

  it("adds no closing line unless asked, so a client sees no file paths", () => {
    assert.equal(config(run(review()).html).closing, "");
  });
});

describe("a file that is read but unusable: exit 1 and no page", () => {
  const cases = {
    "no questions": review({ questions: [] }),
    "questions missing": { id: "r", title: "Review" },
    "not an object": [1],
    "no title": review({ title: "  " }),
    "no review id": review({ id: undefined }),
    "a review id with a space": review({ id: "my review" }),
    "version true": review({ version: true }),
    "version 0": review({ version: 0 }),
    "duplicate question ids": review({ questions: [question(), question()] }),
    "no choices": review({ questions: [question({ choices: undefined })] }),
    "empty choices": review({ questions: [question({ choices: [] })] }),
    "a choice with no label": review({ questions: [question({ choices: [["ship"]] })] }),
    "an empty label": review({ questions: [question({ choices: [["ship", " "]] })] }),
    "a value with a quote": review({ questions: [question({ choices: [['a"b', "x"]] })] }),
    "two values that read the same in the copied text": review({ questions: [question({ choices: [["ship", "a"], ["SHIP", "b"]] })] }),
    "a misspelt key": review({ questions: [question({ choises: [] })] }),
    "an unknown top-level key": review({ footer: "x" }),
    "a number as the question": review({ questions: [question({ question: 4 })] }),
    "half an emoji": '{"id":"r","title":"\\ud83c","questions":[{"id":"q","question":"x","choices":[["a","b"]]}]}',
    "half an emoji in a label": '{"id":"r","title":"t","questions":[{"id":"q","question":"x","choices":[["a","\\ud83c"]]}]}',
    "a key written twice": '{"id":"r","title":"a","title":"b","questions":[]}',
  };
  for (const [name, input] of Object.entries(cases)) {
    it(name, () => {
      const r = run(input);
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^build_page: invalid: /);
      assert.equal(r.html, null);
    });
  }
});

describe("a file that cannot be read: exit 2 and no page", () => {
  const cases = { "missing": undefined, "empty": "", "nested too deep": "[".repeat(100000), "cut short": '{"id":"r","title":"T","questions":[', "not UTF-8": Buffer.from([0xff, 0xfe, 0x00]) };
  for (const [name, input] of Object.entries(cases)) {
    it(name, () => {
      const r = run(input);
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, /^build_page: could not read: /);
      assert.equal(r.html, null);
    });
  }
});

describe("files already on disk", () => {
  it("will not write over its own input", () => {
    const src = join(tmp, "self.json");
    const before = JSON.stringify(review());
    writeFileSync(src, before);
    assert.equal(spawnSync("python3", [BUILD, src, "-o", src]).status, 1);
    assert.equal(readFileSync(src, "utf-8"), before);
  });
  it("cleans up after itself when the page cannot be written", () => {
    const folder = mkdtempSync(join(tmpdir(), "promptback-write-"));
    mkdirSync(join(folder, "taken"));
    const src = join(folder, "in.json");
    writeFileSync(src, JSON.stringify(review()));
    assert.equal(spawnSync("python3", [BUILD, src, "-o", join(folder, "taken")]).status, 2);
    assert.deepEqual(readdirSync(folder).sort(), ["in.json", "taken"]);
  });
  it("leaves an older page alone when the new input is bad", () => {
    const src = join(tmp, "bad.json");
    const out = join(tmp, "old.html");
    writeFileSync(src, "{}");
    writeFileSync(out, "older page");
    assert.equal(spawnSync("python3", [BUILD, src, "-o", out]).status, 1);
    assert.equal(readFileSync(out, "utf-8"), "older page");
  });
});
