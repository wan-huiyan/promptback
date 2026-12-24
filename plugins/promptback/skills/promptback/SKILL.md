---
name: promptback
description: |
  Build a single-file interactive HTML report that collects per-item feedback (approve /
  revise / hold / drop chips + free-text notes) and copies all decisions back out as a
  structured prompt — no backend, works from file:// or any static host, survives reload
  via localStorage. Use when: (1) you produced findings, a plan, a backlog triage, or a
  set of options a reviewer must sign off item by item, (2) the reviewer wants to click
  and type feedback in place instead of retyping decisions into chat, (3) the deliverable
  must be one self-contained .html file (client-facing, offline, no server). Ships a build
  script (a JSON file of questions, each with its own choices, in; one tested HTML page
  out), plus a recipe for adding the same widgets by hand to an existing page. Covers
  clipboard pitfalls (iframe permissions, rejected promises) and browser checks.
author: Huiyan Wan
version: 2.3.1
date: 2026-12-23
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

## Solution: write the questions as JSON, then run the script

Do not write the HTML or JavaScript yourself. Write one JSON file and build the page from it.
`<skill-dir>` is the folder holding this file.

```json
{
  "id": "storefront-q3",
  "title": "Q3 backlog review",
  "intro": "Three things need your call.",
  "questions": [
    {
      "id": "ab-test",
      "section": "Needs your decision",
      "question": "Checkout test: ship variant B?",
      "context": "Plain text. A blank line starts a new paragraph.",
      "badge": "experiment",
      "choices": [
        ["ship", "Ship variant B", "all users get the new form"],
        ["extend", "Extend the test 2 weeks"],
        ["ask", "Discuss"]
      ]
    }
  ]
}
```

```bash
python3 <skill-dir>/scripts/build_page.py questions.json -o review.html
```

Quotes, apostrophes, newlines, `</script>` and emoji are all safe in any value. Exit code 1
means the JSON is wrong (the message says where), 2 means it could not be read. No page is
written unless it exits 0. The full list of keys is at the top of the script.

What you still decide:

- **Each question gets its own real answers** ("Ship variant B", "Extend the test"), not a generic
  approve. A value such as `ship` comes back as `[SHIP]`, followed by the label. Give "let's talk
  first" choices the value `ask`: they come back under "To discuss", not as a decision.
- **Say what a pick will do** when the question is a recommendation. "Approve" alone can mean
  approve the change or approve the status quo. Give the choice a third item, its meaning; it is
  shown under the question and copied out next to the pick, so neither the reviewer nor the
  receiving session has to guess. It stands right above the reviewer's note, so do not write there
  what is still open ("no size set yet"): the note may settle it. Ask for the missing detail in the
  question's `context`.
- **Ordering:** put the items that genuinely need the reviewer's decision FIRST (with their
  question-specific choices), then ratifiable lists (close candidates, approvals), then FYI
  queues. Reviewers run out of attention top-to-bottom.
- **`closing`** is an extra line at the end of the copied text. For your own next agent session,
  point it at the source files ("Read docs/x.md before acting"). For a client, leave it out:
  file paths are a leak and confuse them.
- **`id` and question ids** name the saved picks. To add questions to a page someone may already
  be ticking, keep the review `id` and every old question `id`, add new ones, and rebuild. Raise
  `version` only when you want everyone to start blank.

## Before you send it

The script's page is tested, so check your content, not the machinery: open `review.html`, read
it as the reviewer would, at desktop and phone width, and try one pick and **Copy my answers**.
Then undo your pick and note so the reviewer starts blank (only matters if they use your browser).

If Chrome or Playwright automation blocks `file://`, serve the folder with
`python3 -m http.server` and open `localhost`.

## Adding questions to a page that already exists

For widgets inside an explainer or any other page you did not build with the script, follow
[`references/hand-built-page.md`](references/hand-built-page.md): the four pieces of code, how to
escape each attribute, the file check, and the browser checks. Escaping by hand is where these
pages break, so read it rather than working from memory.

## Example

A backlog-triage review page: ~50 questions across four sections — decision items first,
each with custom chips ("🗑 Delete legacy" / "📌 Keep + fix" / "💬 Discuss"), then close
candidates ("✅ Close" / "🚫 Keep open"), then two build queues ("🚀 Go" / "⏸ Later" /
"❌ Drop"). The reviewer clicks through over coffee, adds notes where it matters, hits
**Copy my answers**, and pastes one message back to their agent:

```
Feedback on the backlog triage. Apply these decisions:

- [KEEP-FIX] #18 — Legacy checkout page: delete or keep?
  chose: Keep + run the fix pass
- [CLOSE] #23 — Redesign the settings page (superseded)
  chose: Close
- [GO] #31 — Add the export CSV endpoint
  chose: Go
  note: cap at 10k rows for now

To discuss. Do not act on these yet:
- [ASK] #42 — Checkout test: ship variant B?
  chose: Discuss

Not answered. Do not assume an answer:
- #44 — Sharable wishlist links

Read docs/reviews/<triage-report>.md for full context before acting.
```

## Notes

- **Clipboard API needs a user gesture** and fails in headless / some `file://` contexts →
  ALWAYS include the `execCommand('copy')` textarea fallback, and **check what it returns**: a
  refused copy returns `false` and throws nothing. If both routes fail, show the text on the page.
  Never say "Copied" unless one of them reported success.
- **Embedded in an `<iframe>`? The copy button silently fails without permission.**
  `navigator.clipboard.writeText` is blocked by Permissions Policy unless the PARENT
  iframe tag carries `allow="clipboard-write"`. Trap: a bare
  `try{ navigator.clipboard.writeText(t) }catch(e){ fallback }` will NOT catch the failure —
  `writeText` returns a *rejected Promise*, not a sync throw, so the fallback never runs
  and the button still flips to "Copied ✓" while nothing was copied. Use
  `writeText(t).then(ok, fallback)` (as the template does) OR add
  `allow="clipboard-write"` to the iframe. It works when the file is opened directly, so it
  passes local testing and only breaks embedded — verify in the *embedded* context.
- **Word the copied text for the ACTUAL recipient.** The cold-start line
  `Read <FILE PATHS> for full context` is right when the paste goes to YOUR next agent
  session. When the reviewer is a CLIENT sending feedback back to you, internal file paths
  are a leak and "paste into the chat" is confusing — drop the path line and word it
  "paste it into your reply to the team". Decide the recipient before writing the copy string.
  (The template already says "paste it into your reply"; you control only `closing`.)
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
  (The build script does both for any choice that has a meaning.)
  Notes without a pick (`[note]`) and `ask` picks come back under their own headings. Neither is a
  decision: answer them in the reply, and record what is decided wherever decisions are tracked.
  Never act on an item listed as not answered.
