/** 95% intervals by resampling tasks, shared by the build (derived.ts) and the leaderboard's script.

    Tasks are the unit: a model's runs on one task aren't independent of each other, and most of the
    uncertainty in a rate comes from which tasks happen to be in the set. Each resample draws as many
    tasks as there are, with replacement, keeps all of a drawn task's runs, and recomputes the number. */
import type { Run } from "./types.ts";

/** Resamples per interval */
export const RESAMPLES = 2000;
/** A fixed seed, so an interval is the same on every build and every reload */
const SEED = 49;
/** Fewer tasks than this give a range that looks precise and isn't (two perfect runs give 100 to 100), so none is shown */
export const MIN_TASKS = 10;

/** mulberry32: a small seeded generator, uniform in [0, 1) */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** The runs grouped by task, in task order */
export const byTask = (runs: Run[]): Run[][] => {
  const groups = new Map<string, Run[]>();
  for (const r of runs) groups.set(r.task, [...(groups.get(r.task) ?? []), r]);
  return [...groups.values()];
};

/** The 2.5th and 97.5th percentiles of `stat` over resamples of `groups`. Null with fewer than MIN_TASKS groups. */
export function interval<T>(
  groups: T[][],
  stat: (picked: T[][]) => number | null,
): [number, number] | null {
  if (groups.length < MIN_TASKS) return null;
  const next = seeded(SEED);
  const values: number[] = [];
  for (let b = 0; b < RESAMPLES; b++) {
    const picked = Array.from(
      { length: groups.length },
      () => groups[Math.floor(next() * groups.length)] ?? [],
    );
    const v = stat(picked);
    if (v !== null && Number.isFinite(v)) values.push(v);
  }
  if (!values.length) return null;
  values.sort((x, y) => x - y);
  const at = (p: number) =>
    values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? Number.NaN;
  return [at(0.025), at(0.975)];
}

/** Share of the picked runs that pass `ok`, or null when there are none */
export const shareOf =
  (ok: (r: Run) => number) =>
  (picked: Run[][]): number | null => {
    let n = 0;
    let s = 0;
    for (const g of picked)
      for (const r of g) {
        n++;
        s += ok(r);
      }
    return n ? s / n : null;
  };

/** The perfect-run rate's interval, as a share */
export const perfectInterval = (runs: Run[]) =>
  interval(
    byTask(runs),
    shareOf((r) => (r.perfect ? 1 : 0)),
  );

/** The mean event share's interval, as a share. Runs with no applicable events have no share, so they're left out */
export const eventInterval = (runs: Run[]) =>
  interval(
    byTask(runs.filter((r) => r.of)),
    shareOf((r) => r.pass / r.of),
  );

/** "38 to 56", in whole percent */
export const rangeLabel = (ci: [number, number] | null) =>
  ci ? `${Math.round(ci[0] * 100)} to ${Math.round(ci[1] * 100)}` : "";
