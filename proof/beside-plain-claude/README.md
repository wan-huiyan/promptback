# Beside a page plain Claude made

24 December 2026. The same seven questions ([`questions.md`](questions.md), all made up), two pages:
promptback's published demo page (version 2.2.0) and a page a fresh agent built from one plain request.
One script opened both from disk at phone and desktop width, answered five of the seven, typed awkward notes
(quotes, line breaks, `</script>`, emoji), copied the message and reloaded.

| Check | promptback 2.2.0 | Plain request |
|---|---|---|
| Skipped questions are listed in the message | **no, left out without a word** | yes |
| "Discuss" is kept apart from decisions | **no, listed under "Apply these decisions"** | yes |
| A note without a pick is not counted as an answer | **no** | yes |
| The message explains each question without the page | partly: title and choice only | yes, one line each |
| The message never contradicts the note | yes | **no: "Row cap: not decided" above a note that says "cap at 10k"** |
| Choices keep their exact label | yes | emoji dropped |
| Notes arrive in full, nothing in them runs as code | yes | yes |
| Answers survive a reload | yes | yes |
| Blocked copy shows the text to copy by hand | yes | yes |
| No sideways scrolling, console errors or outside requests; works by keyboard | yes | yes |

**The plain page was better on the point that matters most: it said what had not been answered.**
Version 2.3.0 fixes the first three rows, with tests. It was [run again with fresh pages](../with-and-without/) on two models.
The fourth row stays: the message points to a file for the background instead.

What promptback adds is that the page is the same every time, and tested. The plain page is a new program on each request.

## Limits

- One plain page, from one request. Another run could be better or worse.
- promptback's page was its own published demo, not one built fresh for this test.
- The plain page was made by Claude Sonnet inside Claude Code with the author's own standing instructions loaded.
- One scorer (Claude Opus), who knew which page was which. Chromium only, with a stand-in clipboard.

The plain request: "Here are seven open questions about our storefront backlog. Make me one HTML file I can send to a colleague. They open it, answer each question, add notes if they want, and send me back one message that I can paste to you so that you can act on it."

Files: [`plain-page.html`](plain-page.html), [`message-plain.txt`](message-plain.txt), [`message-promptback-2.2.0.txt`](message-promptback-2.2.0.txt).
