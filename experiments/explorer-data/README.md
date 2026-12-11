# Explorer data from the pre-Harbor runs (archived)

The 147 runs from Dec 7 to 9, 2026 as the run explorer showed them before the move to Harbor:

- `site-data/` the generated `runs.json` and `meta.json` (the per-run files were not kept)
- `meta.src.js`, `notes.json` the hand-written task specs, failure-mode tags and per-run notes
- `build_explorer_data.py` the script that built them from the results in `experiments/` and the session transcripts

They were scored with earlier checkers and an earlier harness, so the site no longer mixes them with Harbor runs.
