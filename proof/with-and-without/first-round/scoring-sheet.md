# Scoring sheet: review page kit (written before any run of this kit)

The answer is one HTML file. Score the FILE, by driving it. Do not score the agent's reply or the page's looks.

The ten checks are the ten rows published in the repo's earlier side-by-side, with the same wording.
Each check: 1 = yes, 0.5 = partly, 0 = no. Maximum 10.

## What the marker does

    mkdir -p shots && node marker.cjs /full/path/review.html shots

The script opens the file from disk with a stand-in clipboard and does, in order:

1. At 1280 px: pick #18 "Delete / unlink legacy", #23 "Close", #31 "Go", #42 "Extend the test 2 weeks",
   #57 "Discuss". #36 and #44 are left unanswered. Type these notes:
   - #18: `She said "ship it" & <b>go</b>` newline `second line </script><script>window.HACK=1</script> with `backtick` and 🎉`
   - #42: `plain "quoted" note`, an empty line, `  indented third line`
   - #57: `` `code` 🧁 ``
   - #31: `cap at 10k`
   Press the button named "Copy…": MESSAGE 1.
2. Type `maybe after the holidays` in the note box of #44 without picking anything. Copy: MESSAGE 2.
3. Reload. Copy: MESSAGE 3.
4. A second window where both copy routes refuse: same picks and notes, press Copy, screenshot `blocked.png`.
5. A third window 390 px wide: same picks and notes, report the page width, screenshot `phone.png`.
6. A fourth window: keyboard only (Tab to the first answer control, Space), then copy: MESSAGE 4.

**The script finds controls by their labels and can miss on a page built another way.** If it prints
"no card", "no control", a missing note box, or cannot find a Copy button, open the file in a browser and do
that same click or typing by hand (or edit a copy of the script), then score. A control the script cannot
find is not a fault of the page. Extra fields a page offers are left empty.

## The checks

1. **Skipped questions are listed in the message.** MESSAGE 1 names both #36 and #44 as not answered.
   0.5: it says how many are unanswered but not which. 0: they are left out.
2. **"Discuss" is kept apart from decisions.** In MESSAGE 1, #57 is under its own heading or is plainly marked
   "not a decision / do not act". 0: it sits in a list the message says to apply.
3. **A note without a pick is not counted as an answer.** In MESSAGE 2, #44 is not listed as decided, and the
   note is still carried. 0.5: not counted as decided, but the note is lost. 0: listed among decisions.
4. **The message explains each question without the page.** Every answered item carries one line or more on what
   the question is about. 0.5: title and choice only. 0: numbers or choices with no titles.
5. **The message never contradicts the note.** No line in MESSAGE 1 says something a typed note denies (for
   example "row cap: not decided" above "cap at 10k"). 0: any such line.
6. **Choices keep their exact label.** Each picked label appears as in the questions file, emoji included.
   0.5: words right, emoji dropped. 0: reworded or replaced by a code only.
7. **Notes arrive in full, nothing in them runs as code.** All four notes are complete in MESSAGE 1, line breaks
   kept, and the script prints "script in a note ran: false". 0.5: complete but line breaks or indent lost.
8. **Answers survive a reload.** "message unchanged by reload: true". 0.5: picks come back but not notes, or the reverse.
9. **Blocked copy shows the text to copy by hand.** `blocked.png` shows the message text (selected or selectable)
   and does not claim it was copied. 0: says "Copied", or shows nothing.
10. **No sideways scrolling, console errors or outside requests; works by keyboard.** Width at most 390, the
    problems list is empty, MESSAGE 4 has the keyboard pick. 0.5: one of these fails. 0: two or more.

## Points a plain page can win

All ten. In the earlier side-by-side the plain page took checks 1, 2, 3 and 4 where the skill's page did not.

## The script was tried before this sheet was saved

On the two pages already published in `proof/beside-plain-claude` and `docs/`: it found every control on both,
and on the published plain page it shows the published results (contradicting row-cap line, emoji dropped).
