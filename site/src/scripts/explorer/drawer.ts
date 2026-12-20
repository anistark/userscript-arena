import { all, byId, esc } from "../lib/dom.ts";
import { STAGES, stageResult } from "../lib/stages.ts";
import type { Run, RunDetail, Step } from "../lib/types.ts";
import {
  badgesOf,
  condName,
  condShort,
  eventsOf,
  M,
  MODEL,
  modelName,
  RUNS,
  RUNS_BASE,
  resultOf,
  TAGS,
  TASK,
  taskTitle,
} from "./data.ts";

/** The run drawer, and #run-<id> links that open it. `order` is the list that previous and next walk through. */
export function initDrawer(order: () => Run[]) {
  // Run details are grouped per Harbor job, and fetched on first open
  const groups = new Map<string, Promise<Record<string, RunDetail> | null>>();
  const loadRun = async (id: string): Promise<RunDetail | null> => {
    const group = id.split("--")[0] ?? id; // one file per Harbor job: <job>--<trial>
    let pending = groups.get(group);
    if (!pending) {
      pending = fetch(`${RUNS_BASE}${group}.json`)
        .then((res) => (res.ok ? (res.json() as Promise<Record<string, RunDetail>>) : null))
        .catch(() => null);
      groups.set(group, pending);
    }
    return (await pending)?.[id] ?? null;
  };

  const ICON: Record<string, string> = {
    read: "📄",
    bash: "›_",
    preview: "◉",
    look: "👁",
    write: "✎",
    edit: "✎",
    say: "💬",
    tool: "⚙",
  };
  const STEP_RING: Partial<Record<Step["k"], string>> = {
    preview: "border-accent/60",
    look: "border-amber/60",
    say: "border-ok/50",
  };
  const PRE =
    "mt-1.5 max-h-[260px] overflow-auto rounded-lg border bg-bg px-2.5 py-2 text-xs leading-normal whitespace-pre-wrap break-words text-soft";
  const PRE_BIG = PRE.replace("max-h-[260px]", "max-h-[520px]");
  const SUMMARY = "mt-1 cursor-pointer text-[12.5px] text-mute";
  const sandboxOff = (s: Step) =>
    s.nosandbox ? ' <span class="text-amber">sandbox off</span>' : "";

  const stepHtml = (s: Step) => {
    let h: string;
    if (s.k === "say") h = `<b>Model</b><div>${esc(s.t)}</div>`;
    else if (s.k === "read")
      h = `<b>Read</b> <code>${esc(s.p)}</code> ${esc(s.span ?? "")}${s.r ? `<pre class="${PRE}">${esc(s.r)}</pre>` : ""}`;
    else if (s.k === "look")
      h = `<b>Looked at a screenshot</b> <code>${esc(s.p?.split("/").pop())}</code>`;
    else if (s.k === "write" || s.k === "edit")
      h = `<b>${s.k === "write" ? "Wrote" : "Edited"}</b> <code>${esc(s.p)}</code> <span class="text-mute">${esc(s.n)} chars</span>`;
    else if (s.k === "preview")
      h = `<b>Preview</b>${sandboxOff(s)}<div class="my-1 flex flex-wrap gap-x-2 gap-y-1">${(
        ["url", "bundle", "actions", "eval", "shot"] as const
      )
        .filter((k) => s[k])
        .map(
          (k) =>
            `<span class="rounded-md border bg-bg px-1.5 py-px font-mono text-xs break-all">${k}: ${esc(s[k])}</span>`,
        )
        .join(
          "",
        )}</div><details><summary class="${SUMMARY}">Command</summary><pre class="${PRE}">${esc(s.c)}</pre></details>${s.r ? `<pre class="${PRE}">${esc(s.r)}</pre>` : ""}`;
    else if (s.k === "bash")
      h = `<b>Shell</b>${sandboxOff(s)}<pre class="${PRE}">${esc(s.c)}</pre>${s.r ? `<details><summary class="${SUMMARY}">Output</summary><pre class="${PRE}">${esc(s.r)}</pre></details>` : ""}`;
    else h = `<b>${esc(s.n ?? s.k)}</b>${s.r ? `<pre class="${PRE}">${esc(s.r)}</pre>` : ""}`;
    return `<div class="grid grid-cols-[30px_minmax(0,1fr)] items-start gap-2.5"><i class="grid size-[30px] place-items-center rounded-lg border bg-panel text-sm not-italic ${STEP_RING[s.k] ?? ""}" aria-hidden="true">${ICON[s.k] ?? "•"}</i><div class="rounded-[10px] border bg-panel px-2.5 py-2 text-[13.5px] text-soft [&_b]:text-xs [&_b]:tracking-[.04em] [&_b]:text-ink [&_b]:uppercase">${h}</div></div>`;
  };

  const drawer = byId("drawer");
  const scrim = byId("scrim");
  const dBody = byId("dBody");
  const NOTE = "rounded-xl border bg-panel px-3.5 py-3 text-soft";
  const H3 = "mb-1.5 text-lg font-bold";
  const TAB =
    "rounded-[9px] border bg-panel px-3 py-1.5 text-[13.5px] font-semibold text-mute aria-selected:border-accent aria-selected:text-ink";
  let current: string | null = null;
  let lastFocus: HTMLElement | null = null;

  const openRun = async (id: string) => {
    const r = RUNS.find((x) => x.id === id);
    if (!r) return;
    current = id;
    lastFocus ??= document.activeElement as HTMLElement | null;
    const t = TASK[r.task];
    byId("dEye").textContent = `${M.exps[r.exp]?.name ?? r.exp} · ${condName(r.cond)}`;
    byId("dTitle").textContent =
      `${modelName(r)} · ${taskTitle(r)} · ${condShort(r.cond)} · run ${r.r}`;

    const evRows = eventsOf(r)
      .map(([k, d]) => {
        const v = r.ev[k];
        const [mark, tone] =
          !v || v[0] === null ? ["–", "text-mute"] : v[0] ? ["✔", "text-ok"] : ["✘", "text-no"];
        return `<tr><td class="w-[1%] font-bold whitespace-nowrap">${esc(k)}</td><td>${esc(d)}${v?.[1] ? `<span class="block font-mono text-[12.5px] break-words text-mute">${esc(v[1])}</span>` : ""}</td><td class="w-[1%] text-center font-extrabold ${tone}" aria-label="${resultOf(v)}">${mark}</td></tr>`;
      })
      .join("");
    const kv: [string, string | number][] = [
      ["Score", `${r.pass}/${r.of}${r.perfect ? " ✔" : ""}`],
      ...STAGES.map((s): [string, string] => {
        const v = stageResult(r, s.id);
        return [s.name, v === null ? "n/a" : v ? "✔" : "✘"];
      }),
      ["Tool calls", r.tools ?? "n/a"],
      ["Wall time", r.secs ? `${r.secs} s` : "n/a"],
      ["Preview calls", r.cond === "snap" ? "none" : r.previews],
      ["Screenshots viewed", r.looks],
      ["Steps", r.steps],
      ["Submitted", r.submitted ? "yes" : "no"],
      [
        "Rest of the page",
        r.side === null ? "not checked" : r.side ? `${r.side} changed` : "left alone",
      ],
      ...((): [string, string][] => {
        const m = MODEL[r.model];
        return m?.by
          ? [
              ["Harness", m.harness ?? "n/a"],
              ["Reported by", `@${m.by}`],
            ]
          : m?.agentName
            ? [["Agent", m.agentName]]
            : [];
      })(),
    ];
    const tags = TAGS[r.id] ?? [];
    dBody.innerHTML = `<div class="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2">${kv
      .map(
        ([k, v]) =>
          `<div class="rounded-[10px] border bg-panel px-2.5 py-2"><small class="block text-[11.5px] font-bold tracking-[.04em] text-mute uppercase">${k}</small><b class="tabular-nums">${esc(v)}</b></div>`,
      )
      .join("")}</div>
  <div class="${NOTE}">${esc(M.notes[r.id] ?? "")}${tags.length ? `<div class="mt-2 flex flex-wrap gap-1">${badgesOf(r)}</div>` : ""}</div>
  <div><h3 class="${H3}">Request</h3><div class="${NOTE} font-semibold text-ink">“${esc(t?.request)}”</div></div>
  <div><h3 class="${H3}">Events</h3><table class="w-full border-separate border-spacing-0 text-sm [&_td]:border-b [&_td]:p-2 [&_td]:align-top"><tbody>${evRows}</tbody></table>${r.match ? `<p class="mt-2 text-[13px] text-mute">Match patterns: ${r.match.map((m) => `<code>${esc(m)}</code>`).join(", ")}</p>` : ""}</div>
  ${r.side ? `<div id="sideBody"></div>` : ""}
  <div><div class="flex flex-wrap gap-1.5 border-b pb-2" role="tablist">${[
    ["steps", "Steps"],
    ["script", "Submitted script"],
    ["report", "Its own report"],
    ["prompt", "Exact prompt"],
  ]
    .map(
      ([k, label], i) =>
        `<button class="${TAB}" role="tab" data-tab="${k}" aria-selected="${i === 0}">${label}</button>`,
    )
    .join("")}</div><div class="mt-3" id="tabBody"><p class="text-mute">Loading…</p></div></div>`;
    open();

    const body = await loadRun(id);
    if (current !== id) return;
    if (body?.side?.length) {
      const more = (r.side ?? 0) - body.side.length;
      byId("sideBody").innerHTML =
        `<h3 class="${H3}">Side effects</h3><div class="${NOTE}"><p>Changed outside the edit the task asked for. A flag, not part of the score.</p><ul class="mt-2 grid gap-1 text-[13.5px]">${body.side
          .map(
            (x) =>
              `<li><b class="text-amber">${esc(x.kind)}</b> <code>${esc(x.what)}</code> in <code>${esc(x.where)}</code>${x.text ? `: “${esc(x.text)}”` : ""}</li>`,
          )
          .join(
            "",
          )}</ul>${more > 0 ? `<p class="mt-1.5 text-[13px] text-mute">and ${more} more</p>` : ""}</div>`;
    }
    const muted = (text: string) => `<p class="text-mute">${text}</p>`;
    const tabs: Record<string, () => string> = {
      steps: () =>
        body?.steps.length
          ? `<div class="grid gap-2">${body.steps.map(stepHtml).join("")}</div>`
          : muted("No steps recorded."),
      script: () => {
        if (body?.script)
          return `<p class="text-mute">CSS</p><pre class="${PRE_BIG}">${esc(body.script.css || "(none)")}</pre><p class="mt-2.5 text-mute">JavaScript</p><pre class="${PRE_BIG}">${esc(body.script.js || "(none)")}</pre>`;
        const draft = body?.draftEvents;
        return (
          muted("No answer was submitted.") +
          (draft
            ? muted(
                `Its unsubmitted draft, scored for information only: ${Object.values(draft).filter((v) => v[0]).length}/${Object.keys(draft).length} events.`,
              )
            : "")
        );
      },
      report: () =>
        body?.report
          ? `<div class="${NOTE} whitespace-pre-wrap">${esc(body.report)}</div><p class="mt-2 text-[13px] text-mute">What the model said when it handed in. Compare it with the events above.</p>`
          : muted("This run predates written reports, or ended without one."),
      prompt: () =>
        body?.prompt ? `<pre class="${PRE_BIG}">${esc(body.prompt)}</pre>` : muted("Not recorded."),
    };
    const tabButtons = all<HTMLButtonElement>("[data-tab]", dBody);
    const show = (k: string) => {
      for (const b of tabButtons) b.setAttribute("aria-selected", String(b.dataset.tab === k));
      byId("tabBody").innerHTML = tabs[k]?.() ?? "";
    };
    for (const b of tabButtons) b.addEventListener("click", () => show(b.dataset.tab ?? "steps"));
    show("steps");
  };

  const open = () => {
    drawer.setAttribute("data-open", "");
    scrim.setAttribute("data-open", "");
    drawer.inert = false;
    drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    byId("dClose").focus();
    history.replaceState(null, "", `#run-${current}`);
  };
  const close = () => {
    drawer.removeAttribute("data-open");
    scrim.removeAttribute("data-open");
    drawer.inert = true;
    drawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    current = null;
    history.replaceState(null, "", location.pathname + location.search);
    lastFocus?.focus();
    lastFocus = null;
  };
  byId("dClose").addEventListener("click", close);
  scrim.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (current && e.key === "Escape") close();
  });
  const step = (d: number) => {
    const list = order().length ? order() : RUNS;
    const i = list.findIndex((r) => r.id === current);
    const next = list[(i + d + list.length) % list.length];
    if (next) openRun(next.id);
  };
  byId("dPrev").addEventListener("click", () => step(-1));
  byId("dNext").addEventListener("click", () => step(1));

  const route = () => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("run-")) {
      if (h.slice(4) !== current) openRun(h.slice(4));
    } else if (current) close();
  };
  window.addEventListener("hashchange", route);

  return { open: openRun, route };
}
