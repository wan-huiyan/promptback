# promptback

**Send one HTML file. The reviewer clicks a real answer to each question and pastes one message back.**

For when the person who has to decide does not have Claude and will not install anything: a client, a product manager, your boss. It is a Claude Code skill. It collects decisions, not comments: each question has its own choices, such as "Ship variant B" or "Extend the test".

**[Try the live demo](https://wan-huiyan.github.io/promptback/demo-review-page.html)**: click some answers, then press "Copy my answers". All data on it is made up.

![Demo — decision items with question-specific chips](docs/demo-decisions.png)

*The same page is one file in this repo, [`docs/demo-review-page.html`](docs/demo-review-page.html).*

![A made-up review: picks are clicked, one note is typed, "Copy my answers" is pressed, and the copied message is pasted into a reply box](docs/demo-recording.gif)

*A made-up review, about 20 seconds, recorded from the demo page by [a script](scripts/record_demo.cjs) in a headless browser. The reply box is a stand-in; the text in it arrived by a real paste.*

This is what came back from that page after three picks and one note (copied out of the browser):

```
Feedback on Q3 storefront backlog — review & decide. Apply these decisions:

- [KEEP-FIX] #18 — Legacy checkout: delete or keep?
  chose: 📌 Keep + run the fix pass
- [EXTEND] #42 — Checkout A/B test: ship variant B?
  chose: ⏳ Extend the test 2 weeks
  note: Run it through the freeze, then decide.
- [GO] #31 — Order-history CSV export endpoint
  chose: 🚀 Go

Not answered. Do not assume an answer:
- #57 — Search vendor renewal: renew, renegotiate, or replace?
- #23 — Redesign the settings page
- #36 — Cart badge count races on slow connections
- #44 — Sharable wishlist links

Read docs/backlog-triage.md for full context before acting.
```

## Beside just asking Claude

A plain request can build such a page too. In one side-by-side the plain page was better on the point that matters most: it listed the questions nobody had answered, and promptback left them out. Version 2.3.0 fixes that. What promptback gives you is the same tested page every time. [Both pages, both messages and the full table](proof/beside-plain-claude/).

We then tested 2.3.0 on new questions: three pages with the skill and three without, on two models, each scored on ten checks by markers who were not told which was which.

| Model | With the skill | Without |
|---|---|---|
| Opus 5.6 | 9.2 of 10 | 8.5 |
| Sonnet 5.6 | 8.8 | 8.1 |

**About level**, and the checks lean towards the skill: version 2.3.0 was changed to do better on them.

- **Better with it:** choices come back word for word, emoji included.
- **Better without it, on Opus:** the message repeats some background, so it makes sense without the page. promptback sends the title and the pick.
- **The rest of the gap is partly our test.** Every plain page said the largest group size was missing although the note gave it, because the test left the page's separate box empty. Three of the skill's six pages contradicted the note as well. 2.3.1 changes the instruction that led to that; it has not been tested again.

[Every page, message and score](proof/with-and-without/).

## What is checked

The skill ships the page template and a build script, so Claude writes a JSON file of questions and no HTML. The tests in this repo run the script and drive the built page in Chromium:

| Case | Checked |
|---|---|
| Quotes, apostrophes, newlines, `</script>`, emoji in questions, labels and notes | Shown as text and copied out exactly |
| The browser refuses the clipboard | The page does not say "Copied"; it shows the text to copy by hand |
| Reload in the middle of a review | Picks and notes come back |
| Questions skipped, or answered with a note but no pick | Listed in the message as not answered, with "do not assume an answer" |
| 390px phone width, very long words | Nothing runs off the side |
| A bad question file (no choices, repeated id, cut off) | No page is written |

```bash
npm test                  # build script and hand-written snippets, no dependencies
npm install && npx playwright install chromium
npm run test:browser      # the built page in a real browser
```

Not checked: Safari, Firefox, and real phones.

[![GitHub release](https://img.shields.io/github/v/release/wan-huiyan/promptback)](https://github.com/wan-huiyan/promptback/releases)
[![license](https://img.shields.io/github/license/wan-huiyan/promptback)](LICENSE)
[![last commit](https://img.shields.io/github/last-commit/wan-huiyan/promptback)](https://github.com/wan-huiyan/promptback/commits)
[![Tests](https://github.com/wan-huiyan/promptback/actions/workflows/test.yml/badge.svg)](https://github.com/wan-huiyan/promptback/actions/workflows/test.yml)
[![Claude Code](https://img.shields.io/badge/Claude_Code-skill-orange)](https://claude.com/claude-code)

## Quick Start

```
You: I triaged our open issues. Turn the report into an HTML page my manager
     can give feedback on, especially the ones that need a decision.

Claude: [invokes promptback]
        → writes questions.json: decisions first, each with its own choices
        → python3 scripts/build_page.py questions.json -o review.html
        → opens it for you to check

You: send review.html. Your manager clicks, hits "Copy my answers", pastes it
     into a reply. You paste that reply to Claude.
```

The question file and every key are described at the top of
[`build_page.py`](plugins/promptback/skills/promptback/scripts/build_page.py).

## Installation

**Claude Code plugin:**

```bash
/plugin marketplace add wan-huiyan/promptback
/plugin install promptback@wan-huiyan-promptback
```

**Or copy the skill folder** (remove an older copy first):

```bash
git clone --depth 1 https://github.com/wan-huiyan/promptback.git /tmp/promptback
mkdir -p ~/.claude/skills && cp -R /tmp/promptback/plugins/promptback/skills/promptback ~/.claude/skills/promptback
```

**Cursor** (2.4+): `npx skills add wan-huiyan/promptback --global`, or run the two lines above with `~/.cursor/skills` in place of `~/.claude/skills`.

The person making the page needs `python3`. The reviewer needs only a web browser.

## How it compares

Other tools are bigger and do much more. Checked against each project's own README and docs on 23 December 2026; they change fast, so check again.

| | promptback | [Plannotator](https://github.com/backnotprop/plannotator) | [commentable-html](https://github.com/urikanonov/ai-marketplace/tree/main/plugins/commentable-html) | [human-review](https://github.com/petergyang/human-review) |
|---|---|---|---|---|
| Main job | Get answers to a list of questions | Annotate plans, documents and diffs; an inbox for agent questions | Comment anywhere in an HTML report | Edit and comment on HTML or Markdown |
| Choices per question | Yes, that is the whole page | Yes, in plans, Markdown documents and its inbox; its docs say not on HTML pages | Yes, through checklists and table columns with a list of options | Its README describes edits and comments, not choices |
| What the person answering needs | A browser and the file | The app; its browser share links can carry comments, but its docs say that flow is moving to deprecated support | A browser and the file | The tool running on their machine (Node) |
| How answers get back | They paste one message | Sent to the agent; shared reviews are imported | Copy all, or an exported file | Sent to the waiting agent |

So promptback is not the only way to collect choices in one file: commentable-html can too. Pick promptback when the whole task is "answer these questions" and you want a short page with nothing else on it. Pick the others to comment on or edit the document itself.

![Demo — close candidates and the build queue](docs/demo-queues.png)

## Design choices

- **The model writes data, the script writes HTML.** Hand-written attributes used to break on an apostrophe (`Haven't run it`) and kill every button on the page. The script escapes every value.
- **"Copied" means copied.** A refused clipboard does not throw: `writeText` returns a rejected promise and `execCommand` returns `false`. The page checks both.
- **The token and the label travel together** (`[EXTEND]`, then `chose: Extend the test 2 weeks`), so the next session cannot misread a pick.
- **File paths are opt-in.** The closing line of the copied text is off unless you set it, so a client does not see your paths.
- **Picks are saved under the review's `id`.** Add questions later with the same ids and earlier picks stay.
- **Adding questions to a page you already have** is still supported by hand: see [`references/hand-built-page.md`](plugins/promptback/skills/promptback/references/hand-built-page.md).

## Limits

- **One reviewer per browser.** Two reviewers send two messages; there is nothing that merges them.
- **Not a form service.** No sign-in, no server, no record except the pasted message.
- **Saved picks belong to the browser and the file's location.** Moving the file can hide earlier picks.
- **Inside an iframe** the clipboard may be blocked unless the parent allows it (`allow="clipboard-write"`). The page then shows the text to copy by hand.
- **The page needs JavaScript.** If an email or chat app only previews the attachment, the reviewer has to open the file in a browser.

## Related Skills

- [skill-anonymizer](https://github.com/wan-huiyan/skill-anonymizer) — audits a skill for private data before publishing
- [observational-analysis-rigor](https://github.com/wan-huiyan/observational-analysis-rigor) — its data file check compares shipped datasets with their source

*Formerly `interactive-feedback-report`; old GitHub links redirect here.*

## Version History

- **2.3.1** (2026-12-24) — A choice's explanation must stay true whatever the reviewer's note says. In a test, three of six pages put an explanation next to a pick that the note below it contradicted, such as "none is set yet". Not tested again yet.
- **2.3.0** (2026-12-24) — **The message now says what was not answered.** Skipped questions are listed under "Not answered. Do not assume an answer"; before, they were left out without a word. A note without a pick is no longer counted as an answer, and "Discuss" (any choice whose value is `ask`) has its own heading instead of sitting under "Apply these decisions". A "Next unanswered" button jumps to what is left. Found by comparing the page with one plain Claude made
- **2.2.0** (2026-12-23) — **The skill now ships the page.** A template and `scripts/build_page.py` turn a JSON file of questions into one HTML file, so no model hand-writes HTML. Fixes issue 2: a refused `execCommand('copy')` returns `false` without throwing, and the old fallback then reported success. The page now says "Copied" only when a copy route succeeds, and otherwise shows the text. The hand-written recipe moved to `references/hand-built-page.md` with the same fix. New builder tests and a Chromium check.
- **2.1.0** (2026-08-07) — **Escape every widget attribute, and verify by reading them back out.** An apostrophe in a `data-opts` label closes that single-quoted attribute early and the widget loop throws: measured on the demo page, 4 of 7 widgets survive if it hits the fifth, 0 of 7 if it hits the first, and the copy button dies either way. A raw `"` in `data-q` is quieter — the title truncates with no error, and a decision comes back attached to half a question. New: the escape rule for both, a verification step that parses the attributes and checks their shape, a fourth page piece that warns the reviewer on screen when a widget rendered no chips, and the reusable lesson that a page-level checker returns CLEAN on a page whose every widget is dead. Also fixed: a Node test harness's fake clipboard is silently discarded on Node 22+, and the README's git-clone install named a path with no `SKILL.md` in it.
- **2.0.0** (2026-07-17) — Renamed from `interactive-feedback-report` to `promptback`. Identifier rename only, no functional change; major bump because the install string changed to `/plugin install promptback@wan-huiyan-promptback`. Old GitHub URLs redirect.
- **1.1.0** (2026-07-17) — First full owner round-trip confirmed in production; new guidance: define tick SEMANTICS ("Meaning of ticks" legend in `buildPrompt()` + a `.meaning` line on the widget) whenever a chip means "adopt the recommendation" — a bare [APPROVE] on a recommendation-shaped question is ambiguous to the receiving session.
- **1.0.0** (2026-07-16) — Initial public release: widget/state/dock pattern, question-specific decision chips, clipboard fallback chain, addendum mode, browser verification recipe, synthetic demo page + screenshots.

## License

MIT — see [LICENSE](LICENSE). All examples and screenshots use made-up data.
