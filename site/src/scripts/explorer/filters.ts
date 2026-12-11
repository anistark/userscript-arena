/** The run list's filters, and how they map to the URL's query string (?task=jump&model=opus-5-5&cond=prev). */
export interface Filters {
  exp: string;
  task: string;
  models: string[];
  conds: string[];
  mode: string;
  out: string;
}

export const noFilters = (): Filters => ({
  exp: "",
  task: "",
  models: [],
  conds: [],
  mode: "",
  out: "",
});

export function toQuery(f: Filters): string {
  const q = new URLSearchParams();
  for (const key of ["exp", "task", "mode", "out"] as const) if (f[key]) q.set(key, f[key]);
  for (const m of f.models) q.append("model", m);
  for (const c of f.conds) q.append("cond", c);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function fromQuery(search: string): Filters {
  const q = new URLSearchParams(search);
  return {
    exp: q.get("exp") ?? "",
    task: q.get("task") ?? "",
    models: q.getAll("model"),
    conds: q.getAll("cond"),
    mode: q.get("mode") ?? "",
    out: q.get("out") ?? "",
  };
}
