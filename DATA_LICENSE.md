# Data license

The code in this repository is under the Apache License 2.0 ([LICENSE](LICENSE)). The data is under the [Creative Commons Attribution 4.0 International license](https://creativecommons.org/licenses/by/4.0/) (CC BY 4.0), with one exception: the page snapshots, below.

## What counts as data

- Task specs in `tasks/*/source.toml`: the requests, events, traps, pass rules and reference answers
- The generated Harbor datasets in `datasets/`, apart from the snapshots they copy
- Run results: Harbor job output, rewards, checker details, the scripts models handed in and their trajectories
- The website's run data in `site/src/_data/` and `site/src/assets/runs/`
- The research log, `site/src/_data/researchLog.json`

You may share and adapt it for any purpose, commercial included, as long as you give credit. Credit "Userscript Arena" and link to the repository. For a single task, also name its contributors where they are listed.

## The exception: page snapshots

`tasks/*/snapshot.html`, and the copies of it in `datasets/`, are trimmed copies of real pages. Their content belongs to those pages, so they keep the source's license rather than this one. Each task records it in `source.toml` as `snapshot_license`.

| Source | Tasks | License |
|---|---|---|
| Wikipedia | copylink, sticky, width | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Share-alike: copies and adaptations of these snapshots stay under CC BY-SA 4.0. Attribute the article and its history. |
| meta.discourse.org | author-highlight, dates, hide-suggested, jump | The site's terms of service. The posts belong to their authors. Check those terms before redistributing the snapshots outside this project. |
| GitHub | github-sidebar | A GitHub page. The repository shown, greasemonkey/greasemonkey, is MIT licensed. GitHub's own page markup is GitHub's. |

New tasks should use pages whose content can be redistributed: Wikipedia, openly licensed sites, or apps the project hosts itself. See [CONTRIBUTING.md](CONTRIBUTING.md).

This is a summary to make reuse easy, not legal advice. The license texts linked above are what apply.
