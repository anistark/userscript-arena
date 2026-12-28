---
name: status-update
description: Draft a short status update on the Userscript Arena research, ready to paste into Discord. What we ran since a date, the current findings, and what comes next, with every number read from the site data. Use when the user asks for a status update, a Discord update, a message about where the research stands, or types /status-update, optionally with a start date. Not for how a benchmark run in progress is going, which is run-status.
---

# Status update

Draft the message and show it in the chat. Never post it anywhere: the user pastes it.

## Steps

1. Pick the start of the window: the date the user gives, else the date in the title of the last status update in this conversation, else leave it out for the last 7 days.

2. From the repo root, print the facts:

   ```sh
   just status-update --since 2026-12-26
   ```

   It prints today's figures as the site computes them, the figures at the last commit before the window, the runs added and rescored since, and the research log entries of the window. Take every number from this output, never from memory or from an older update. The log's text holds the numbers of its own day, so use it for what happened and the other sections for where things stand.

3. Write the message in the format below, inside a `text` code block so it can be copied as is.

4. Under the block, in one to three lines: the window you used, and anything the user should check before posting. Always say so if the script printed `NOT ON THE LIVE SITE YET`, because readers will follow the link to older numbers, and if "Next" is your suggestion rather than something the user decided.

## Format

```text
**Userscript Arena status, Dec 28**

**What we ran**
- Added Opus 5.6 and Sonnet 5.6, three samples of every task with and without the live preview (588 runs). Total is now 2,497 runs across 13 models and 49 tasks.
- Fixed seven checkers that were failing good answers, and rescored every model on those tasks.

**Findings**
- The live preview lifts perfect runs on the hard tasks from 40% to 54%.
- Opus 5.6 is at 84% overall and Opus 5.5 at 83%, too close to call. Fable 5.2 is at 79%, Sonnet 5.6 at 76%.
- With the preview, the top three reach about 90%, so these tasks are getting too easy for them.
- The most common failure is still scope: 301 runs had the script load on too few pages.
- In-app navigation broke 22% of the runs tested on it, re-renders 9%.

**Next:** harder tasks, so the top models can be told apart.

<https://anistark.github.io/userscript-arena/>
```

This is an example of the shape, not a source of numbers.

- **Title:** today's date, as in the example.
- **No introduction.** Readers know the project: don't say what it is, how it works or what a perfect run means.
- **What we ran:** one to three bullets. New models, runs, tasks, rescores and checker fixes in the window. Leave out site and tooling changes unless they change what the numbers mean. If nothing ran, drop this section.
- **Findings:** three to five bullets, the most important first. Lead with what changed in the window and give the old figure when it moved ("up from 80%"). Fill up with the standing findings.
- **Next:** one line. Use what the user said comes next. Otherwise suggest one thing the findings point to.
- The `<>` around the link stops Discord from adding a preview card.

## Rules

- The message is public. No cost, token counts, rate limits, failed jobs or other ops details, and nothing from `internal/`.
- Don't rank models a few points apart. Say they are too close to call.
- If a result moved because a checker was fixed, say that. It isn't the model getting better.
- The preview's lift is averaged over all models, so it also moves when models join. Don't present that move as a finding.
- Report results that got worse as plainly as the ones that got better.
- Short plain sentences. No semicolons, no em or en dashes, no hype, no emoji.
- Under 1,500 characters. Discord cuts off at 2,000.
- For another place (Slack, a thread, an email), keep the content and rules and change only the markup.
