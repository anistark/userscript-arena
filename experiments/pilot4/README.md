# Screenshot and preview ablation (Dec 8 to 9, 2026, archived)

The same requests and snapshots as the snapshot-only runs in `../pilot2/` and `../pilot3/`, with one change: the model also had a preview tool that opens the live page in headless Chrome, injects a draft, runs actions, evaluates JavaScript and saves a screenshot. Up to 20 calls per run. Four models, three runs each on width, jump, sticky and dates (48 runs).

Copy-link buttons on Wikipedia were added on Dec 9 as an easy control, in both conditions (24 runs). After a clipboard fix to the preview tool, its preview runs were repeated (12 runs). 84 runs in all.

- `prompts.md` the setup and the clipboard note added for the rerun
- `tools/preview.mjs` the preview tool as the models used it
- `subs/` the preview runs' answers, and `subs-snapshot/` the copy-link snapshot runs
- `results/` the scores, including `v2/` for the copy-link rerun and `backfix/` for answers re-scored after the back step was made to wait for the page to load

The models' working folders (`work/`) are kept out of the repository. Scored outside Harbor with earlier scorers, so the numbers aren't comparable with the current runs.
