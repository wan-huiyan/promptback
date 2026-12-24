# With and without the skill

Agents were asked for one HTML page: seven questions somebody answers, and one message back. Three runs a side on two models, each page scored out of 10 by two markers.

| Model | With the skill | Without |
|---|---|---|
| Opus 5.6 | 9.2 | 8.5 |
| Sonnet 5.6 | 8.8 | 8.1 |

**About level.** With three runs a side, a gap under a point can be chance. All of it comes from three of the ten checks:

| Check | With the skill | Without |
|---|---|---|
| 4. The message explains each question without the page | half marks: title and choice only | full marks on Opus, mostly half on Sonnet |
| 5. The message never contradicts the note | 3 of 6 pages | none of 6 |
| 6. Choices keep their exact label | all 6 pages | all 6 dropped the emoji, words right |

On the other seven checks every page got full marks, on both sides: skipped questions listed, "Talk it over" kept apart, a note without a pick not counted as an answer, notes complete, answers kept after a reload, the text shown when copying was blocked, and no errors on a phone-size screen or by keyboard.

**Read check 5 with care.** Every plain page gave question T9 its own box for the largest group size. The script typed the size in the note and left that box empty, so all six said the size was missing although the note gives it (four in the words "not given"). A person who saw the box would probably have used it. Without check 5 the scores are 8.5 against 8.5 (Opus) and 8.5 against 8.1 (Sonnet), out of 9.

**It found a fault in the skill too.** Three of its six pages explained the pick with text that the note below it contradicted: "none is set yet" (Opus, page 1), "12 is only a first suggestion" (Sonnet, page 1) and "a largest group size are still needed" (Sonnet, page 2). That text is copied out next to the pick. Version 2.3.1 tells the agent not to write that. The test has not been repeated since.

## How it was run

- 24 December 2026, in Claude Code subagents that do not load the author's own settings.
- Both sides got the same task. One side was first told to read the skill, version 2.3.0, as "a guide for this kind of work, use what helps".
- **This is the second round.** In the first, the questions were also the worked example inside the skill, which favoured it. It came out further ahead there: 9.5 against 7.5 on Opus and 9.5 against 8.7 on Sonnet. We wrote new questions the skill does not contain and ran everything again. The first round is in [`first-round/`](first-round/).
- The ten checks come from [an earlier comparison](../beside-plain-claude/) that version 2.3.0 was changed to do better on, so they still favour the skill.
- One script answered every page the same way: [`marker.cjs`](marker.cjs), with Playwright. It was extended after the pages were made, because three of them did not show the question codes where it looked.
- Two Opus 5.6 agents marked each page from the script's output and screenshots, without being told which side made it. The skill's pages look alike, so they may have guessed.
- Chromium only, with a stand-in clipboard. The library and its figures are invented.

## Files

- `task/`: what both sides were given
- `scoring-sheet.md`: the ten checks, written before any run on these questions
- `pages/` and `messages/`: every page, and what the script got from it
- `marks.csv`: every score from both markers, check by check
