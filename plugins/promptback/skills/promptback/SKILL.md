---
name: promptback
description: |
  Build a single-file interactive HTML report that collects per-item feedback (approve /
  revise / hold / drop chips + free-text notes) and copies all decisions back out as a
  structured prompt — no backend, works from file:// or any static host, survives reload
  via localStorage. Use when: (1) you produced findings, a plan, a backlog triage, or a
  set of options a reviewer must sign off item by item, (2) the reviewer wants to click
  and type feedback in place instead of retyping decisions into chat, (3) the deliverable
  must be one self-contained .html file (client-facing, offline, no server). Covers the
  widget/state/copy-dock pattern, decision-specific option chips, persistence, clipboard
  pitfalls (iframe permissions, rejected promises), and browser-based verification.
author: Huiyan Wan
version: 2.1.0
date: 2026-08-07
---

# Interactive feedback report → copy-as-prompt

## Problem

You've produced findings / a plan / options the user must give feedback on. A flat HTML
report is read-only — the user reads it, then has to type their decisions back from
scratch, losing the per-item context. You want the deliverable itself to *capture*
feedback in place and hand it back as one structured prompt, with **no backend**: it must
open from `file://` or a static host, survive a page reload, and work offline.

## Context / Trigger Conditions

- "Turn this report into an HTML I can give feedback on, item by item."
- Per-item sign-off needed (approve / revise / hold / drop / discuss) across many
  cards, asks, findings, or options — especially items that need a *decision*, not just a read.
- No server available / single-file deliverable required / client-facing.

## Solution

Build ONE self-contained `.html` with four reusable pieces. Match whatever design tokens
your project already uses so the page feels native.

**1. Per-item widget** — a container carrying a stable id + a human title, a single-select
chip row, and a free-text note:

```html
<div class="fb" data-id="item-42" data-q="#42 — Checkout A/B test: ship variant B?"
     data-opts='[["ship","🚀 Ship B"],["extend","⏳ Extend test"],["ask","💬 Discuss"]]'>
  <p class="fb-ctx">…the context the reviewer needs to decide…</p>
  <div class="fb-chips"></div>           <!-- chips injected by JS so every widget stays consistent -->
  <textarea class="fb-note" placeholder="Notes…"></textarea>
</div>
```

**Escape every value before it goes into its attribute — all three, not just the JSON one.**
Escape `&` → `&amp;` **first**, then the attribute's own quote character:

| attribute | quoted with | escape the quote as | what breaks it |
|---|---|---|---|
| `data-opts` | `'` | `&#39;` | `Haven't run it`, `the bar's label` |
| `data-q`, `data-id` | `"` | `&quot;` | `Rename the "legacy" page?` |

`&` first, or a label whose literal text is `&#39;` comes back as `'`. Nothing else needs
escaping: `<` and `>` are safe inside either kind of quoted attribute.

**The two failures look nothing alike, and the quieter one is `data-q`.** An unescaped
apostrophe in `data-opts` closes the attribute early, so `JSON.parse` throws — and the loop
has no `try/catch`, so the whole script block dies with it. Measured on the seven-widget
demo page: a raw apostrophe in the **fifth** widget's label leaves **4 of 7** widgets alive,
the same apostrophe in the **first** leaves **0 of 7**, and in both cases `copyBtn.onclick`
is never assigned — the page keeps its text, its context and its textareas, and can no
longer hand anything back.

An unescaped double quote in `data-q` throws nothing at all. The title is just **truncated
at the quote**, every widget still renders, the copy button still works, and the reviewer's
decision comes back attached to half a question: `- [SHIP] #18 — Rename the `. There is no
error to notice, which is why the check below counts `data-q` as well.

Generic sections (close candidates, build queues) can share one default chip set; items
that need a real decision get **question-specific options** via `data-opts` — the copied
prompt then carries the actual decision (`[SHIP]`, `[EXTEND]`) instead of a generic
"approve".

**2. State + chips + persistence** (versioned localStorage key; prune empty; restore on load):

```js
const KEY='myreport_feedback_v1';
const DEFAULT_CHIPS=[['approve','✅ Approve'],['revise','✏️ Revise'],['hold','⏸ Hold'],['drop','❌ Drop'],['ask','💬 Discuss']];
let store={}; try{store=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}
const items=[...document.querySelectorAll('.fb')];
items.forEach(fb=>{
  const id=fb.dataset.id, wrap=fb.querySelector('.fb-chips'), note=fb.querySelector('.fb-note');
  const opts=fb.dataset.opts?JSON.parse(fb.dataset.opts):DEFAULT_CHIPS, rec=store[id]||{};
  opts.forEach(([v,label])=>{
    const b=document.createElement('button'); b.className='chip'; b.type='button'; b.dataset.v=v; b.textContent=label;
    b.setAttribute('aria-pressed', rec.decision===v?'true':'false');
    b.onclick=()=>{ const cur=(store[id]||{}).decision, nv=cur===v?'':v;   // click again to deselect
      wrap.querySelectorAll('.chip').forEach(x=>x.setAttribute('aria-pressed','false'));
      if(nv) b.setAttribute('aria-pressed','true'); save(id,{decision:nv}); paint(fb,id); };
    wrap.appendChild(b);
  });
  if(rec.note) note.value=rec.note;
  note.oninput=()=>{ save(id,{note:note.value}); paint(fb,id); };
  paint(fb,id);
});
function save(id,patch){ store[id]={...store[id],...patch};
  if(!store[id].decision && !(store[id].note||'').trim()) delete store[id];
  try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){} count(); }
function paint(fb,id){ const r=store[id]||{}; fb.classList.toggle('answered', !!(r.decision||(r.note||'').trim())); }
function count(){ document.getElementById('fbCount').textContent=Object.keys(store).length; }
count();
```

**3. Copy-as-prompt dock** (fixed bar; builds a SELF-CONTAINED prompt; clipboard + execCommand fallback):

```js
function buildPrompt(){
  const L=['Feedback on <DELIVERABLE NAME>. Apply these decisions:',''];
  items.forEach(fb=>{ const r=store[fb.dataset.id]; if(!r) return;
    const dec=r.decision?`[${r.decision.toUpperCase()}]`:'[note]', n=(r.note||'').trim();
    L.push(`- ${dec} ${fb.dataset.q}${n?` — ${n}`:''}`); });
  if(!Object.keys(store).length) L.push('(no items marked yet)');
  L.push('', 'Read <FILE PATHS> for full context before acting.');     // <- makes the paste cold-start
  return L.join('\n');
}
document.getElementById('copyBtn').onclick=()=>{ const t=buildPrompt();
  (navigator.clipboard?.writeText(t)||Promise.reject()).then(toastOK, fb);
  function fb(){ const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta); ta.select();
    try{document.execCommand('copy'); toastOK()}catch(e){prompt('Copy:',t)} ta.remove(); } };
```

**4. A self-check the reviewer can see** — the LAST `<script>` block on the page, after
pieces 2 and 3, and its own block so a throw in either of them cannot suppress it:

```js
(function(){    // IIFE, not top-level const — a name clash with the block above is a
                // SyntaxError, and this check failing silently is the bug it exists to catch
  const all=[...document.querySelectorAll('.fb')],
        dead=all.filter(f=>!f.querySelector('.fb-chips .chip')),
        noCopy=!document.getElementById('copyBtn')?.onclick;   // a throw AFTER the loop kills only this
  const say=[dead.length&&`${dead.length} of ${all.length} items failed to load their options`,
             noCopy&&'the copy button is not wired, so nothing can be sent back'].filter(Boolean);
  if(say.length){ const b=document.createElement('div'); b.className='fb-broken';   // style it loud
    b.textContent=`⚠ ${say.join(' · ')} — don't review this page, send it back.`;
    document.body.prepend(b); }
})();
```

It asks two things: did every widget render chips, and is the copy button wired? The second
matters on its own — a throw **after** the widget loop leaves all seven widgets looking
perfect and kills only the dock, so a chips-only check stays silent while the page's one
way of handing anything back is dead.

What it does not answer: a list that parses but carries the *wrong* labels still needs your
eyes, and a widget you deliberately gave an empty option list will trip it.

CSS essentials: chips are `aria-pressed`-styled buttons (single-select look); `.fb.answered`
gets a left-border/glow so progress is visible; the dock is `position:fixed;bottom:0`.

**Ordering:** put the items that genuinely need the reviewer's decision FIRST (with their
question-specific chips), then ratifiable lists (close candidates, approvals), then FYI
queues. Reviewers run out of attention top-to-bottom.

## Verification

**First, before you open anything: read the widget attributes back out of the file.**
Parse the attributes, not the page — a page-level HTML checker cannot see this (Notes):

```bash
python3 - review.html <<'PY'
import html, json, re, sys
page = open(sys.argv[1], encoding="utf-8").read()
widgets, problems = len(re.findall(r'class="fb"', page)), []

# data-opts is single-quoted JSON. It must PARSE *and* be a non-empty list of
# [value, label] pairs — `null`, `{}`, `0` and `[]` are all valid JSON and all
# leave the page broken.
declared, usable = len(re.findall(r"\bdata-opts=", page)), 0
for v in re.findall(r"data-opts='([^']*)'", page):
    try:
        o = json.loads(html.unescape(v))
        assert isinstance(o, list) and o, "not a non-empty list"
        assert all(isinstance(p, list) and len(p) == 2 for p in o), "not [value, label] pairs"
        usable += 1
    except Exception as e:
        problems.append(f"data-opts {v[:40]!r} -> {e}")
if usable != declared:
    problems.append(f"{declared} option lists written, {usable} usable")

# data-q and data-id are double-quoted, and a raw " truncates them with NO error at
# all. The only trace in the file is that the value stops somewhere the parser would
# not: a well-formed attribute is followed by whitespace, "/" or ">".
for attr in ("data-q", "data-id"):
    n = len(re.findall(r"\b%s=" % attr, page))
    ok = len(re.findall(r'\b%s="[^"]*"(?=[\s/>])' % attr, page))
    if n != ok:
        problems.append(f'{n - ok} {attr} value(s) end mid-tag — a raw " truncates them silently')
    if n != widgets:
        problems.append(f"{widgets} widgets but {n} {attr} attributes")

print(f"{widgets} widgets · {declared} option lists, {usable} usable")
for p in problems: print("  BROKEN:", p)
sys.exit(0 if widgets and not problems else 1)
PY
```

**Why it checks the shape and not just "does it parse".** Measured in Chromium on the
seven-widget demo page, every one of these is valid JSON and every one leaves the page
broken, so a parse-only check passes all five: `null`, `{}`, `0` and `"approve"` each leave
**1 of 7** widgets alive with the copy button dead, and `[]` leaves a widget that renders no
chips at all.

Then serve over a local port (browser automation typically blocks `file://` —
`python3 -m http.server PORT`, then open `localhost:PORT`). Verify via DOM evaluation, not
screenshots (long pages wedge screenshot subsystems; DOM geometry is the reliable check):

- **assert every widget rendered chips** — `document.querySelectorAll('.fb').length` equals
  the number with a non-empty `.fb-chips`, and `document.getElementById('copyBtn').onclick`
  is not null (one unparsable option list kills both);
- click a chip + dispatch an `input` on a textarea → assert `localStorage[KEY]` holds
  `{decision, note}`, the `#fbCount` increments, and the widget gained `.answered`;
- reload → assert the chip's `aria-pressed` and the note restore;
- click the active chip again → assert it deselects and the store entry is pruned;
- reconstruct `buildPrompt()` output and assert it renders `- [DECISION] <title> — <note>`;
- click the real copy button → assert it doesn't throw (clipboard may reject in headless →
  the execCommand fallback must run);
- geometry: `scrollWidth === clientWidth` (no horizontal overflow), dock pinned to the
  viewport bottom;
- **clean up your test entries from localStorage** so the real reviewer starts blank.

## Example

A backlog-triage review page: ~50 widgets across four sections — decision items first,
each with custom chips ("🗑 Delete legacy" / "📌 Keep + fix" / "💬 Discuss"), then close
candidates ("✅ Close" / "🚫 Keep open"), then two build queues ("🚀 Go" / "⏸ Later" /
"❌ Drop"). The reviewer clicks through over coffee, adds notes where it matters, hits
**Copy decisions as prompt**, and pastes one message back to their agent:

```
Feedback on the backlog triage. Apply these decisions:

- [KEEP-FIX] #18 — Legacy checkout page: delete or keep?
- [CLOSE] #23 — Redesign the settings page (superseded)
- [GO] #31 — Add the export CSV endpoint — cap at 10k rows for now

Read docs/reviews/<triage-report>.md for full context before acting.
```

## Notes

- **A checker that validates the PAGE cannot see a broken attribute VALUE.** This is the
  reusable half of the escaping rule above, and it was measured twice, on two pages.
  In the browser, on this repo's own demo page: one raw apostrophe in the first label left
  **0 of 7 widgets alive with a dead copy button**. Against an HTML checker (show-and-tell's
  `check_html.py`), on a page that checker otherwise passes: the broken page and the working
  page got **the same exit-0 CLEAN verdict, word for word**. It checks tag balance and CSS
  variables and never parses an attribute value. Whenever your content goes inside an
  attribute, verify by parsing that attribute back out; a green page checker says nothing
  about it.
- **Clipboard API needs a user gesture** and fails in headless / some `file://` contexts →
  ALWAYS include the `execCommand('copy')` textarea fallback (and a final `prompt()` so
  nothing is lost).
- **Embedded in an `<iframe>`? The copy button silently fails without permission.**
  `navigator.clipboard.writeText` is blocked by Permissions Policy unless the PARENT
  iframe tag carries `allow="clipboard-write"`. Trap: a bare
  `try{ navigator.clipboard.writeText(t) }catch(e){ fallback }` will NOT catch the failure —
  `writeText` returns a *rejected Promise*, not a sync throw, so the fallback never runs
  and the button still flips to "Copied ✓" while nothing was copied. Use
  `writeText(t).then(ok, fallback)` (as in the dock snippet) OR add
  `allow="clipboard-write"` to the iframe. It works when the file is opened directly, so it
  passes local testing and only breaks embedded — verify in the *embedded* context.
- **Testing the clipboard in Node instead of a browser? `navigator` is a getter with no
  setter, so your fake is never installed.** Node defines `navigator` on `globalThis` as an
  accessor property, so `global.navigator = {clipboard: …}` does nothing. Whether it does
  nothing *loudly* depends on the mode, not the module system: assigning to a getter-only
  property is a **silent no-op in sloppy mode** and a `TypeError` in **strict mode** — and
  since ES modules are always strict and CommonJS is not, in practice the silent version is
  the `.cjs` or `.js` harness. The real `navigator` has no `clipboard`, so the code takes
  the fallback path for the wrong reason and the test passes having never once exercised the
  clipboard path.

  Measured on three runtimes: **Node 20** has no `navigator` at all and the assignment
  works; **Node 22 and 24** silently discard it. So the same harness is meaningful on one
  version and proves nothing on another, and both report success — this repo's own CI runs
  Node 20 and 22. Two fixes, both needed:
  - install the fake with
    `Object.defineProperty(globalThis, 'navigator', {value: fake, configurable: true})`;
  - **assert the fake's `writeText` was actually called** before asserting anything about
    the fallback. A test that cannot tell "the fallback ran because the primary rejected"
    from "the fallback ran because the primary was never wired" is not testing the
    fallback.

  A Node harness is a substitute for the browser, not a replacement: it does not cover
  rendering, layout, or a real clipboard write.
- **Word the copied text for the ACTUAL recipient.** The cold-start line
  `Read <FILE PATHS> for full context` is right when the paste goes to YOUR next agent
  session. When the reviewer is a CLIENT sending feedback back to you, internal file paths
  are a leak and "paste into the chat" is confusing — drop the path line and word it
  "paste it into your reply to the team". Decide the recipient before writing the copy string.
- **Version the localStorage key** (`_v1`) so a later schema change doesn't silently merge
  with old saved input; prune records that have neither a decision nor a note.
- **Choose low-entropy localStorage key names** (plain lowercase words + `_v1`, no digit
  clusters) — high-entropy-looking strings can trip secret scanners (e.g. gitleaks'
  generic-api-key rule) in CI.
- **Extending a shipped page the reviewer may ALREADY be ticking → addendum mode.** You
  cannot observe the reviewer's localStorage, so when adding items to a live review page:
  ADD new widgets with NEW stable `data-id`s (plus a banner "everything above is unchanged —
  your ticks are preserved"); never rename or remove existing `data-id`s or rewrite existing
  `data-q` labels (ids key the store; `data-q` feeds the copied prompt). Verify, don't
  assume: seed a fake pre-existing tick in localStorage, reload, assert the old widget
  restores beside a new one — then remove the test key.
- **Later content-enhancement passes must not touch the widget machinery.** If another
  agent enriches the page afterwards, pin the `<script>` block (record its hash and assert
  it unchanged), state the widget contract ("don't touch `.fb` ids/data attributes; insert
  new content after the textarea"), and re-run the live widget check afterwards.
- **Single-select chips** via `aria-pressed` (clear siblings on select; clicking the active
  chip deselects). Reach for multi-select only if items genuinely need several tags.
- **The copied prompt must cold-start** the next session — prepend a one-line instruction
  and append "read <file paths> for context". A bare list of decisions isn't actionable
  without the source docs.
- Inject the chips from JS (don't hand-write them per widget) so every item stays
  consistent and adding a decision option is a one-line change.
- **Define tick SEMANTICS in the copied prompt when a chip means "adopt the recommendation"
  (v1.1.0 — first full owner round-trip confirmed in production).** A real review round
  validated the whole loop end-to-end: the owner ticked every widget, hit copy, and pasted
  into a fresh agent session — the paste cold-started the apply round with zero ambiguity,
  including two REVISE+note overrides that cleanly reversed the report's own recommendations.
  The load-bearing detail: on widgets whose question is recommendation-shaped ("we recommend
  X; the alternative is Y"), a bare `[APPROVE]` is ambiguous to the receiving session —
  approve the change, or approve the status quo the report defended? Fix it twice: (1) put a
  one-line `.meaning` legend on the widget itself ("✅ Approve = do X · ✏️ Revise + note = Y
  instead"), and (2) append a **"Meaning of ticks" section to `buildPrompt()`** restating the
  same mapping for exactly those widgets, so the copied prompt carries its own decoding key.
  Free-text-only answers (`[note]`/discussion chips) ride the same prompt fine — answer them
  in the reply and record dispositions wherever the decisions are tracked.
