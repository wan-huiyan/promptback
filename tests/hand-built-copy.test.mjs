/**
 * Issue 2: execCommand('copy') returns false when refused and throws nothing, so the old
 * fallback reported success over an empty clipboard. This runs the dock snippet from
 * references/hand-built-page.md against a stand-in page and checks what it REPORTS.
 * (The built page is checked in a real browser by tests/browser/check_page.mjs.)
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const reference = readFileSync(resolve(ROOT, "plugins/promptback/skills/promptback/references/hand-built-page.md"), "utf-8");
const dock = reference.match(/```js\n(function buildPrompt\(\)\{[\s\S]*?)\n```/);

async function clickCopy({ write, exec }) {
  const seen = { write: [], exec: 0, toast: 0, shown: null };
  const button = {};
  const element = () => {
    const e = { style: {}, kids: [], setAttribute() {}, select() {}, focus() {}, remove() {},
      append(...kids) { e.kids.push(...kids); },
      querySelector: () => e.kids.find((k) => k.tag === "textarea") ?? null };
    return e;
  };
  const toast = { style: { set opacity(v) { if (v === 1) seen.toast++; } } };
  const context = vm.createContext({
    items: [], store: {}, setTimeout: () => {},
    navigator: { clipboard: { writeText: (t) => { seen.write.push(t); return write ? Promise.resolve() : Promise.reject(new Error("refused")); } } },
    document: {
      getElementById: (id) => (id === "copyBtn" ? button : id === "toast" ? toast : null),
      createElement: (tag) => Object.assign(element(), { tag }),
      body: { appendChild: (e) => { if (e.id === "fbManual") seen.panel = e; } },
      querySelector: () => null,
      execCommand: () => { seen.exec++; if (exec === "throws") throw new Error("nope"); return exec; },
    },
  });
  vm.runInContext(dock[1], context);
  button.onclick();
  await new Promise((r) => setImmediate(r));
  seen.shown = seen.panel?.querySelector("textarea").value ?? null;
  return seen;
}

describe("the hand-written copy dock", () => {
  it("is in the reference", () => assert.ok(dock, "no ```js block starting with function buildPrompt()"));
  it("writeText works: says copied, no fallback", async () => {
    const s = await clickCopy({ write: true, exec: false });
    assert.deepEqual([s.write.length, s.exec, s.toast, s.shown], [1, 0, 1, null]);
  });
  it("writeText refused, execCommand works: says copied", async () => {
    const s = await clickCopy({ write: false, exec: true });
    assert.deepEqual([s.write.length, s.exec, s.toast, s.shown], [1, 1, 1, null]);
  });
  for (const exec of [false, "throws"]) {
    it(`both refused (execCommand ${exec}): never says copied, shows the text`, async () => {
      const s = await clickCopy({ write: false, exec });
      assert.equal(s.write.length, 1, "the fake clipboard was never called");
      assert.equal(s.toast, 0);
      assert.equal(s.shown, s.write[0]);
      assert.match(s.shown, /No decisions to apply yet/);
    });
  }
});

describe("the hand-written message", () => {
  const item = (id, q) => ({ dataset: { id, q } });
  const message = (store) => {
    const button = {};
    const context = vm.createContext({ store, items: ["a", "b", "c", "d"].map((id) => item(id, `#${id}`)),
      document: { getElementById: () => button } });
    vm.runInContext(dock[1], context);
    return vm.runInContext("buildPrompt()", context);
  };
  it("keeps decisions, discussion, bare notes and skipped items apart", () => {
    const text = message({ a: { decision: "ship" }, b: { decision: "ask", note: "call me" }, c: { note: "hm" } });
    assert.match(text, /Apply these decisions:\n\n- \[SHIP\] #a\n\nTo discuss\. Do not act on these yet:\n- \[ASK\] #b — call me\n\nA note but no decision\. Do not assume one:\n- \[note\] #c — hm\n\nNot answered\. Do not assume an answer:\n- #d\n/);
  });
  it("says there is nothing to apply when nothing was picked", () => {
    assert.match(message({}), /No decisions to apply yet\.\n\nNot answered\. Do not assume an answer:\n- #a\n- #b\n- #c\n- #d\n/);
  });
});
