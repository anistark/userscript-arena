# Superseded scores

Harbor trials of author-highlight, hide-suggested, dates and github-sidebar scored with the first version of their checkers (Dec 10, 2026). Four checker bugs were fixed after the failure-mode tagging pass found them, and these runs were rescored from the same answers. The rescored trials are the ones on the site.

`scores.json` has one row per superseded trial (98): its job, task, condition, model, round, Harbor reward and per-event summary. The raw trial folders stay out of the repository because their transcripts hold local paths.

## Dec 17, 2026

The screening pass of the 41 new tasks found three more checker bugs, in tasks where no model got every event:

- **first-last-buttons:** the button finder matched labels by substring, so after an in-app jump the re-rendered topic title ("recomm*end*ed") was taken for the "last post" button. Labels now match whole words, and the title is Discourse's own.
- **table-csv:** a cell whose rowspan runs past the table's last row added a row that browsers don't show. The checker and the reference answer both clip it now.
- **iso-dates:** the end of a range written with month names ("April 14 to September 3, 2018") had to be converted. The request asks to leave ranges as they are, so keeping it is accepted too. Full dates with abbreviated months ("Nov. 17, 1967", "24 Sep 1970") had to stay as they were. They are full dates, so converting them is accepted too.
- **table-csv, second pass:** footnote markers like [iv] were not ignored the way [12] and [a] are, and cells had to match space for space ("Nepal China" against "NepalChina"). Both are ignored now.

Their 23 trials from the screening pass were rescored from the same answers. The first rescore of iso-dates and table-csv was superseded by the second pass and is listed here too.
