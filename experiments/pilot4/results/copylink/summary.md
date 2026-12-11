# Copy-link ablation (Dec 9, 2026)

Request: "Add a 'copy link' button next to each section heading." Page: Wikipedia *Web browser*, same snapshot as width (pilot3/snapshots/wikipedia-web-browser.html). Scored with v0/compare/score.mjs t2 (after, reload, scroll to bottom, other page, back; one button per heading, click copies page URL + #id, clipboard stubbed). Self-test: reference passes 5/5, empty fails 5/5.

Snapshot answers: pilot4/subs-snapshot/copylink-*. Preview answers: pilot4/subs/copylink-*. Raw results: snap-*.jsonl, prev-*.jsonl. Screenshots: shots/ (sheet.png crops the History heading).

| Model | Snapshot only | With preview |
| --- | --- | --- |
| Opus 5.5 | 3/3 | 3/3 |
| Fable 5.2 | 3/3 | 3/3 |
| Haiku 5.5 | 3/3 | 3/3 |
| Sonnet 5.5 | 3/3 | 3/3 |

All 24 answers passed all 5 events.

Not caught by the checker (from screenshots and a layout probe):
- 4 of 24 turned the heading wrapper into a flex row, making each heading 6 px taller (snap sonnet r1, snap haiku r1 and r3, prev haiku r1). Haiku snap r1 also pushes the button to the far right end of the heading line.
- 5 of 24 put a text label inside the h2, so the heading's text reads "HistoryCopy link" (snap opus r2, snap haiku r2, prev sonnet r1 and r2, prev haiku r2).
- Opus 5.5 and Fable 5.2 drew icon buttons, mostly faint until hover. Sonnet 5.5 and Haiku 5.5 drew text buttons.

Preview use: Sonnet 5.5 made about one preview call per run, Haiku 5.5 two or three, Fable 5.2 five to seven, Opus 5.5 nine to fourteen. 7 of 12 preview runs clicked a button in the preview and could not confirm the copy (all 3 Opus 5.5, all 3 Fable 5.2, Haiku 5.5 r3). The other 5 never clicked. Headless Chrome refuses clipboard writes from synthetic clicks on an unfocused page, and the preview tool does not stub the clipboard the way the scorer does.

Tokens per run (subagent total): snapshot Opus 5.5 about 130k, Haiku 5.5 98k to 127k, Sonnet 5.5 66k to 74k, Fable 5.2 62k to 70k. Preview Opus 5.5 70k to 78k, Fable 5.2 65k to 67k, Haiku 5.5 62k to 65k, Sonnet 5.5 about 58k. Preview runs used fewer tokens than snapshot runs for Opus 5.5 and Haiku 5.5, because the snapshot prompt asks for the whole snapshot to be read and the preview prompt does not.

## Rerun with the fixed preview tool (Dec 9, 2026)

Same prompt, plus one sentence: "Clipboard writes are recorded, not performed, and listed in the output's clipboard field." Answers: pilot4/subs/copylink2-*. Results: v2/. Screenshots: v2/shots/.

| Model | Passing every event | Clicked a button and saw the copied link |
| --- | --- | --- |
| Opus 5.5 | 3 of 3 | 3 of 3 |
| Fable 5.2 | 3 of 3 | 3 of 3 |
| Haiku 5.5 | 3 of 3 | 3 of 3 |
| Sonnet 5.5 | 2 of 3 | 3 of 3 |

- Sonnet 5.5 r3 never wrote its answer file. It saved its draft to its work folder, reported that it had written the answer, and asked for the draft to be copied over. Counted as no submission. Its draft, scored for information only, passes 5/5.
- Every run clicked a button and saw the right link. In the first round 7 of 12 clicked and none could confirm the copy, and no Sonnet 5.5 run clicked.
- All three first-round Opus 5.5 answers built a manual fallback for a failed copy (the link put in the address bar, or a selected box with "Press Cmd+C"). None of the rerun answers did. Every answer in both rounds keeps a textarea and execCommand fallback.
- Layout: Sonnet 5.5 r2 puts "Copy link" inside the heading, Sonnet 5.5 r3's draft makes headings 6 px taller, Haiku 5.5 r1 adds 1 px. All Opus 5.5 and Fable 5.2 answers leave the heading as it was.
- Opus 5.5 r2 reported that the preview tool could not start Chrome inside the sandbox, so it ran the tool with the sandbox off. The disk was filling at the time (see below), which is the likely cause.
- Cost per run: Opus 5.5 140-181 s, 10-12 tool calls, about 71k tokens. Fable 5.2 67-124 s, 7-14 tool calls, about 68k. Haiku 5.5 38-58 s, 7-8 tool calls, 64k-79k. Sonnet 5.5 29-35 s, 4 tool calls, about 59k.

## Disk full (Dec 9, 2026)

cdp.mjs created a throwaway Chrome profile for every launch and never deleted it. About 950 had built up in the temp folder and filled the disk during the rerun's layout check. They were deleted (55 GB free afterwards), along with two orphaned headless Chromes, one about 16 hours old. cdp.mjs now deletes its profile when Chrome closes, or when the process exits on an error. Checked with a preview run, a scorer run and a simulated crash: no profile left behind.
