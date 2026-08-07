/**
 * The option list lives inside a SINGLE-QUOTED HTML attribute, so an apostrophe in a
 * label closes the attribute early and the widget loop throws on `JSON.parse`. The page
 * still renders and still validates: only parsing the attribute back out finds it.
 *
 * Two things are tested here, and the second is the one that matters — a check that
 * cannot fail proves nothing, so we build a broken page on purpose and assert the check
 * catches it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEMO = resolve(ROOT, "docs/demo-review-page.html");

/** Undo the escaping the skill prescribes: `&` → `&amp;` first, so `'` → `&#39;` last. */
const unescape = (s) => s.replaceAll("&#39;", "'").replaceAll("&amp;", "&");

/** The verification step the SKILL documents, as a function. */
function auditOptionLists(page) {
  const declared = (page.match(/\bdata-opts=/g) || []).length;
  const broken = [];
  let parsed = 0;
  for (const [, value] of page.matchAll(/data-opts='([^']*)'/g)) {
    try {
      const opts = JSON.parse(unescape(value));
      assert.ok(Array.isArray(opts) && opts.length > 0);
      parsed++;
    } catch (e) {
      broken.push(`${value.slice(0, 48)} -> ${e.message}`);
    }
  }
  return { declared, parsed, broken, ok: parsed === declared && broken.length === 0 };
}

/** Put an apostrophe into widget #idx's first label, escaped or not. */
function withApostrophe(page, idx, { escaped }) {
  const attrs = [...page.matchAll(/data-opts='([^']*)'/g)];
  const m = attrs[idx - 1];
  const opts = JSON.parse(unescape(m[1]));
  opts[0][1] = "Haven't run it";
  const raw = JSON.stringify(opts);
  const value = escaped ? raw.replaceAll("&", "&amp;").replaceAll("'", "&#39;") : raw;
  return page.slice(0, m.index) + `data-opts='${value}'` + page.slice(m.index + m[0].length);
}

const demo = readFileSync(DEMO, "utf-8");

describe("the shipped demo page", () => {
  it("declares an option list for every widget", () => {
    const widgets = (demo.match(/class="fb"/g) || []).length;
    assert.equal(auditOptionLists(demo).declared, widgets);
  });
  it("has no unescaped apostrophe — every option list parses back out", () => {
    const r = auditOptionLists(demo);
    assert.deepEqual(r.broken, []);
    assert.equal(r.parsed, r.declared);
  });
});

describe("the audit actually fires (revert-and-watch-it-fail, in-process)", () => {
  // Widget #1 and widget #5 are both covered: which widget breaks changes how many
  // widgets die in the browser, but the audit must catch either.
  for (const idx of [1, 5]) {
    it(`catches a RAW apostrophe in widget #${idx}`, () => {
      const r = auditOptionLists(withApostrophe(demo, idx, { escaped: false }));
      assert.equal(r.ok, false, "a raw apostrophe must be caught");
      assert.equal(r.parsed, r.declared - 1);
      assert.equal(r.broken.length, 1);
    });
    it(`passes the same page once the apostrophe is escaped (widget #${idx})`, () => {
      const r = auditOptionLists(withApostrophe(demo, idx, { escaped: true }));
      assert.equal(r.ok, true);
      assert.equal(r.parsed, r.declared);
    });
  }
  it("round-trips a label whose literal text is an entity — &amp; must be escaped first", () => {
    const raw = JSON.stringify([["v", "literally &#39; in the text"]]);
    const bothEscaped = raw.replaceAll("&", "&amp;").replaceAll("'", "&#39;");
    const onlyApostrophe = raw.replaceAll("'", "&#39;");
    assert.equal(JSON.parse(unescape(bothEscaped))[0][1], "literally &#39; in the text");
    assert.notEqual(JSON.parse(unescape(onlyApostrophe))[0][1], "literally &#39; in the text");
  });
});
