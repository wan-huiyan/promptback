# With and without the skill

Agents were asked for one HTML page: seven questions a colleague answers, and one message back. Three runs a side on two models, each page scored out of 10 by two markers.

| Model | With the skill | Without |
|---|---|---|
| Opus 5.6 | 9.5 | 7.5 |
| Sonnet 5.6 | 9.5 | 8.7 |

**The whole gap comes from two of the ten checks.** On the other eight, the plain pages did as well (one did slightly better on check 4).

| Check | With the skill | Without |
|---|---|---|
| 6. Choices keep their exact label | all 6 pages | none: 4 reworded them, 2 dropped only the emoji |
| 5. The message never contradicts the note | all 6 pages | 2 of 6 |

**Read check 5 with care.** Five of the six plain pages gave question #31 its own box for a row limit. The script typed the limit in the note and left that box empty, so four of those pages wrote "row limit: not given" above a note that gives it. A person who saw the box would probably have used it. Without check 5 the scores are 8.5 against 7.5 (Opus) and 8.5 against 8.0 (Sonnet), out of 9.

Every page, on both sides, listed the skipped questions, kept "Discuss" apart, survived a reload, showed the text when copying was blocked and worked by keyboard.

## How it was run

- 24 December 2026, in Claude Code subagents that do not load the author's own settings.
- Both sides got the same task. One side was first told to read the skill, version 2.3.0, as "a guide for this kind of work, use what helps".
- The ten checks come from [an earlier comparison](../beside-plain-claude/) that version 2.3.0 was changed to do better on, so they favour the skill.
- One script answered every page the same way: [`marker.cjs`](marker.cjs), with Playwright. Three Opus pages without the skill had reworded the choices and laid out the cards differently, so the script could not find them. For those it was adapted to pick by position ([`marker-adapted.cjs`](marker-adapted.cjs)).
- Two Opus 5.6 agents marked each page from the script's output and screenshots, without being told which side made it. The skill's pages look alike, so they may have guessed.
- One Opus run with the skill saved no file, because the agent type is labelled read-only. It was run again with a line saying that writing was allowed.
- Chromium only, with a stand-in clipboard.

## Files

- `task/`: what both sides were given
- `scoring-sheet.md`: the ten checks, written before any run
- `pages/` and `messages/`: every page, and what the script got from it
- `marks.csv`: every score from both markers
