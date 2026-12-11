import { toQuery } from "../explorer/filters.ts";
import { initScoreboard } from "../explorer/scoreboard.ts";
import { byId } from "../lib/dom.ts";

/* Entry for /leaderboard/. A scoreboard cell opens the explorer's run list with that cell's filters. */

const explorerUrl = byId("explorerData").dataset.explorerUrl ?? "/explorer/";
// The scoreboard is on the page only once there are model runs
if (document.getElementById("boardTable")) {
  initScoreboard((filters) => location.assign(explorerUrl + toQuery(filters)));
}
