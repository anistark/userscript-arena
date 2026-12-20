/** Shapes of the explorer data that scripts/build_site_data.py writes from Harbor jobs to src/_data and src/assets/runs. */

export interface Model {
  id: string;
  name: string;
  full: string;
  /** The agent the runs were made in, as Harbor names it (terminus-2, opencode, ...) */
  agent?: string;
  /** A run reported from someone else's harness: their GitHub username, and the harness */
  by?: string;
  harness?: string;
  /** The same model run here through a second agent: the id of the model's own entry, and the agent's name */
  base?: string;
  agentName?: string;
}
export interface Cond {
  name: string;
  short: string;
  d: string;
}
export interface Exp {
  name: string;
  date: string;
  d: string;
}
export interface Task {
  id: string;
  exp: string;
  site: string;
  title: string;
  request: string;
  page: string;
  kind: string;
  trap: string;
  pass: string;
  /** [event key, description] in the order the checker runs them */
  events: [string, string][];
  selftest: string;
  first: string;
  /** A task with no trap: it shows what a model does on a plain edit, and is left out of the hard-task metrics */
  control: boolean;
  /** How many pages the task holds out from the preview tool: graded, never previewed */
  heldOut?: number;
}
export interface Mode {
  id: string;
  /** title */
  t: string;
  /** description */
  d: string;
  /** fail: cost events. flag: worth knowing, may still have passed */
  kind: "fail" | "flag";
}
/** One entry in the research log (_data/researchLog.json). Add fields only when an entry needs them. */
export interface LogEntry {
  /** ISO date, 2026-12-08 */
  date: string;
  /** What kind of change: checker, harness, ... The log page builds its filters from the kinds present. */
  kind: string;
  title: string;
  detail: string;
}
export interface Meta {
  models: Model[];
  conds: Record<string, Cond>;
  exps: Record<string, Exp>;
  tasks: Task[];
  modes: Mode[];
  /** failure mode id → run ids */
  tags: Record<string, string[]>;
  /** run id → note */
  notes: Record<string, string>;
  /** Runs scored and then left out: preview runs that went around the preview tool */
  leftOut?: { previewTool: number };
  /** Oracle trials in Harbor (reference answers), which validate the tasks */
  validation?: { oracle_trials: number; oracle_passed: number };
}

/** [passed (null: not applicable), detail] */
export type EventResult = [boolean | null, string?];

export interface Run {
  id: string;
  exp: string;
  task: string;
  cond: string;
  model: string;
  r: number;
  ev: Record<string, EventResult>;
  pass: number;
  of: number;
  perfect: boolean;
  tools: number | null;
  secs: number | null;
  previews: number;
  looks: number;
  nosandbox: boolean;
  submitted: boolean;
  match: string[] | null;
  steps: number;
  /** How many elements outside the edit the script changed (harness/side-effects.mjs). Null: not checked */
  side: number | null;
}

export interface Step {
  k: "say" | "read" | "look" | "write" | "edit" | "preview" | "bash" | "tool";
  t?: string;
  p?: string;
  span?: string;
  r?: string;
  n?: number | string;
  c?: string;
  nosandbox?: boolean;
  url?: string;
  bundle?: string;
  actions?: string;
  eval?: string;
  shot?: string;
}

/** One element a script changed that the task didn't ask for */
export interface SideEffect {
  kind: "hidden" | "removed" | "reworded";
  where: string;
  what: string;
  text: string;
}

export interface RunDetail {
  script: { match?: string[]; css?: string; js?: string } | null;
  steps: Step[];
  report: string | null;
  prompt: string | null;
  draftEvents?: Record<string, EventResult>;
  /** The first few side effects, for a run that had any */
  side?: SideEffect[];
}

/** What the leaderboard and the explorer's run list inline for their scripts */
export interface ExplorerData {
  meta: Meta;
  runs: Run[];
}
