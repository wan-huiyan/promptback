/**
 * The widget's three data- attributes are the page's only fragile surface, and both ways
 * they break are silent:
 *   - `data-opts` is single-quoted JSON. An apostrophe closes it early, JSON.parse throws,
 *     and the whole script block dies — widgets AND the copy dock.
 *   - `data-q` / `data-id` are double-quoted. A raw " truncates the value with no error at
 *     all: every widget still renders and the reviewer's decision comes back attached to
 *     half a question.
 * Neither leaves the HTML invalid, so only reading the attributes back out finds them.
 *
 * THIS FILE RUNS THE SNIPPET THE SKILL SHIPS (references/hand-built-page.md), lifted out of the
 * markdown at test time.
 * An earlier version scored a hand-written reimplementation instead, which meant the
 * documented command could rot to nothing while the suite stayed green — the same
 * "the check and the thing checked are not the same thing" defect the skill is about.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = resolve(ROOT, "plugins/promptback/skills/promptback/references/hand-built-page.md");
const DEMO = resolve(ROOT, "docs/demo-review-page.html");

const skill = readFileSync(SKILL, "utf-8");
const demo = readFileSync(DEMO, "utf-8");  // built by build_page.py
const tmp = mkdtempSync(join(tmpdir(), "promptback-"));

/** The verification command SKILL.md documents, pulled out of its own code fence. */
function documentedChecker() {
  const m = skill.match(/```bash\npython3 - review\.html <<'PY'\n([\s\S]*?)\nPY\n```/);
  assert.ok(m, "references/hand-built-page.md no longer ships the `python3 - review.html <<'PY'` verification block");
  const path = join(tmp, "check.py");
  writeFileSync(path, m[1]);
  return path;
}

/** Run it. Returns the exit code — 0 clean, 1 problems found. */
function check(html, name) {
  const page = join(tmp, `${name}.html`);
  writeFileSync(page, html);
  try {
    execFileSync("python3", [documentedChecker(), page], { encoding: "utf-8" });
    return 0;
  } catch (e) {
    if (e.status === undefined) throw e; // python missing / snippet is not valid python
    return e.status;
  }
}

const unescape = (s) => s.replaceAll("&#39;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

/** Replace widget #idx's option list with `value` (raw text, as it would sit in the file). */
function withOpts(idx, value) {
  const m = [...demo.matchAll(/data-opts='([^']*)'/g)][idx - 1];
  return demo.slice(0, m.index) + `data-opts='${value}'` + demo.slice(m.index + m[0].length);
}
/** Put an apostrophe in widget #idx's first label, escaped or not. */
function withApostrophe(idx, { escaped }) {
  const m = [...demo.matchAll(/data-opts='([^']*)'/g)][idx - 1];
  const opts = JSON.parse(unescape(m[1]));
  opts[0][1] = "Haven't run it";
  const raw = JSON.stringify(opts);
  return withOpts(idx, escaped ? raw.replaceAll("&", "&amp;").replaceAll("'", "&#39;") : raw);
}
/** Put a double quote in the first widget's title, escaped or not. */
function withQuoteInTitle({ escaped }) {
  const m = [...demo.matchAll(/data-q="([^"]*)"/g)][0];
  const title = escaped
    ? "#18 — Rename the &quot;legacy&quot; page?"
    : '#18 — Rename the "legacy" page?';
  return demo.slice(0, m.index) + `data-q="${title}"` + demo.slice(m.index + m[0].length);
}

before(() => {
  // If python3 is missing the whole file would silently pass; refuse instead.
  execFileSync("python3", ["--version"]);
});

describe("the shipped demo page", () => {
  it("passes the checker the reference documents", () => {
    assert.equal(check(demo, "demo"), 0);
  });
  it("so does a built page whose choices carry a meaning", () => {
    const out = join(tmp, "with-meanings.html");
    execFileSync("python3", [resolve(ROOT, "plugins/promptback/skills/promptback/scripts/build_page.py"),
      resolve(ROOT, "tests/fixtures/hostile.json"), "-o", out]);
    assert.equal(check(readFileSync(out, "utf-8"), "meanings-checked"), 0);
  });
  it("has an option list, a title and an id for every widget", () => {
    const widgets = (demo.match(/class="fb"/g) || []).length;
    assert.ok(widgets > 0);
    for (const attr of ["data-opts", "data-q", "data-id"]) {
      assert.equal((demo.match(new RegExp(`\\b${attr}=`, "g")) || []).length, widgets, attr);
    }
  });
  it("carries the fourth piece — the on-screen self-check", () => {
    assert.match(demo, /fb-broken/, "the demo page should demonstrate the recipe it documents");
  });
});

describe("the documented checker catches what it claims to (revert-and-watch-it-fail)", () => {
  // Which widget breaks changes how many die in the browser; the checker must catch either.
  for (const idx of [1, 5]) {
    it(`fires on a raw apostrophe in widget #${idx}`, () => {
      assert.equal(check(withApostrophe(idx, { escaped: false }), `raw${idx}`), 1);
    });
    it(`passes once that apostrophe is escaped (widget #${idx})`, () => {
      assert.equal(check(withApostrophe(idx, { escaped: true }), `esc${idx}`), 0);
    });
  }

  it('fires on a raw double quote in data-q — which throws NOTHING in the browser', () => {
    assert.equal(check(withQuoteInTitle({ escaped: false }), "dqraw"), 1);
  });
  it("passes once that quote is &quot;", () => {
    assert.equal(check(withQuoteInTitle({ escaped: true }), "dqesc"), 0);
  });

  // Every one of these is valid JSON, so a parse-only check waves them all through.
  // Measured in Chromium: null/{}/0/"approve" each leave 1 of 7 widgets alive with the
  // copy button dead; [] leaves a widget that renders no chips.
  for (const value of ["null", "{}", "0", '"approve"', "[]", '[["ship"]]']) {
    it(`fires on data-opts='${value}' — valid JSON, unusable options`, () => {
      assert.equal(check(withOpts(2, value), `shape${value.replace(/\W/g, "")}`), 1);
    });
  }

  it("refuses a page with no widgets at all rather than calling it clean", () => {
    assert.equal(check("<html><body>nothing here</body></html>", "empty"), 1);
  });
});

describe("the guidance the checker depends on is still in the reference", () => {
  it("documents the escape for both quote characters, ampersand first", () => {
    assert.match(skill, /&amp;/, "the & -> &amp; step");
    assert.match(skill, /&#39;/, "the ' -> &#39; step for data-opts");
    assert.match(skill, /&quot;/, 'the " -> &quot; step for data-q / data-id');
  });
  it("keeps the self-check scoped in a function, not top-level consts", () => {
    const piece4 = skill.match(/\*\*4\. A self-check[\s\S]*?```js\n([\s\S]*?)```/);
    assert.ok(piece4, "piece 4 is gone from the reference");
    assert.match(
      piece4[1],
      /^\(function\s*\(\)/,
      "a top-level const in a second script block is a SyntaxError if the name is already " +
        "taken, and the self-check would then fail silently — the bug it exists to catch"
    );
  });
});

describe("a label whose literal text is an entity", () => {
  it("round-trips only when & is escaped first", () => {
    const raw = JSON.stringify([["v", "literally &#39; in the text"]]);
    const both = raw.replaceAll("&", "&amp;").replaceAll("'", "&#39;");
    const only = raw.replaceAll("'", "&#39;");
    assert.equal(JSON.parse(unescape(both))[0][1], "literally &#39; in the text");
    assert.notEqual(JSON.parse(unescape(only))[0][1], "literally &#39; in the text");
  });
});
