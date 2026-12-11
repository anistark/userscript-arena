import { initDrawer } from "../explorer/drawer.ts";
import { initRunList } from "../explorer/run-list.ts";
import { keepPlace } from "../lib/keep-place.ts";

/* Entry for /explorer/, the run list. Filters come from the URL (?task=jump&model=opus), #run-<id> opens a run. */

const list = initRunList((id) => drawer.open(id));
const drawer = initDrawer(() => list.visible());
drawer.route();
keepPlace();
