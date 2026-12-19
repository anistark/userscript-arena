// Held-out pages (#6): pages a task grades on that the preview tool won't open.
// A Discourse thread is matched by its topic id, so another slug or post number still counts as the same thread.
// Any other page is matched by host and path, and so is everything under that path. Queries and anchors are ignored.
// The list holds SHA-256 hashes of these keys, not URLs, so reading the file doesn't tell the model which pages are graded.
// scripts/build_datasets.py writes the list with the same keys (held_out_keys there).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const sha = (s) => createHash('sha256').update(s).digest('hex');

/** The keys a URL is held out under: its Discourse topic, or its path and every path above it */
export function keysOf(url) {
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  const topic = host === 'meta.discourse.org' && u.pathname.match(/^\/t\/(?:[^/]+\/)?(\d+)(?:\/|$)/);
  if (topic) return [`topic:${topic[1]}`];
  let path = decodeURIComponent(u.pathname).replace(/\/+$/, '');
  if (host === 'github.com') path = path.toLowerCase();
  const parts = path.split('/').filter(Boolean);
  return parts.map((_, i) => `${host}/${parts.slice(0, i + 1).join('/')}`);
}

/** The held-out hashes from the file PREVIEW_HELD_OUT names, or none */
export function loadHeldOut(file = process.env.PREVIEW_HELD_OUT) {
  if (!file) return new Set();
  try { return new Set(JSON.parse(readFileSync(file, 'utf8'))); } catch { return new Set(); }
}

/** Whether `url` is one of the held-out pages, or under one */
export function isHeldOut(url, held) {
  if (!held.size) return false;
  try { return keysOf(url).some((k) => held.has(sha(k))); } catch { return false; }
}

export const REFUSED = 'This page is held out for grading, so the preview tool won\'t open it. Test on other pages of the same kind.';
