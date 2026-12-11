import { keepPlace } from "../lib/keep-place.ts";

/* Entry for /log/ and /log/<kind>/. Each kind is its own page; old ?kind= links go to it. */

const kind = new URLSearchParams(location.search).get("kind");
if (kind && /^[a-z-]+$/.test(kind))
  location.replace(new URL(`${kind}/`, document.baseURI.replace(/[^/]*$/, "")));
else keepPlace();
