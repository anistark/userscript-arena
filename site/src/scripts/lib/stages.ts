import type { Run } from "./types.ts";

/** The three stages a run's events fall into. A run is perfect when it passes all three.
    Works: the edit is right on the page as first loaded.
    Reaches: it is also right on other pages of the same kind, and when the user arrives another way.
    Holds: it stays right as the page changes under it. */
export const STAGES = [
  {
    id: "works",
    name: "Works",
    d: "Right on the page as first loaded",
    events: ["after", "typing", "subsections"],
  },
  {
    id: "reaches",
    name: "Reaches",
    d: "Also right on other pages, and when the user arrives another way",
    events: [
      "entry",
      "deepLink",
      "otherPage",
      "unseen",
      "unseen2",
      "commit",
      "commits",
      "issue",
      // The tougher tasks' other pages, each picked for one difficulty
      "living",
      "notAPerson",
      "note",
      "dayBefore",
      "lists",
      "numbered",
      "code",
      "block",
      "blanks",
      "money",
      "links",
      "laterVersion",
      "prefix",
      "flag",
      "end",
    ],
  },
  {
    id: "holds",
    name: "Holds",
    d: "Stays right as the page changes under it",
    events: [
      "reload",
      "scroll",
      "further",
      "back",
      "inAppNav",
      "inAppNavBack",
      "nextPage",
      "deeper",
      "contents",
      "contentsAgain",
      "contentsSub",
      "loadMore",
      "rerender",
      "timer",
      "sort",
      "reopen",
      "again",
      "filter",
    ],
  },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

/** Whether a run passed every scored event in a stage. Null when the task scores none of them. */
export function stageResult(r: Run, stage: StageId): boolean | null {
  const events = STAGES.find((s) => s.id === stage)?.events ?? [];
  const scored = events.map((e) => r.ev[e]?.[0]).filter((v) => v !== undefined && v !== null);
  return scored.length ? scored.every(Boolean) : null;
}

/** The first stage a run failed, or null for a perfect run */
export function firstFailed(r: Run): StageId | null {
  for (const s of STAGES) if (stageResult(r, s.id) === false) return s.id;
  return null;
}

/** Stage counts for a set of runs. Reaches and Holds count only the runs that work,
    so each stage reads as its own question rather than repeating the first stage's failures. */
export function stageCounts(rs: Run[]) {
  const works = rs.filter((r) => stageResult(r, "works") !== false);
  const pass = (stage: StageId) => works.filter((r) => stageResult(r, stage) !== false).length;
  return {
    runs: rs.length,
    works: works.length,
    reaches: pass("reaches"),
    holds: pass("holds"),
    perfect: rs.filter((r) => r.perfect).length,
  };
}
