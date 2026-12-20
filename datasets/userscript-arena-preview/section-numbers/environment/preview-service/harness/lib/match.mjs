// Chrome extension match-pattern test.
export function matches(pattern, url) {
  if (pattern === '<all_urls>') return /^(https?|file|ftp):/.test(url);
  const m = pattern.match(/^(\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/); if (!m) return false;
  const u = new URL(url); const [, scheme, host, path] = m;
  if (scheme === '*' ? !['http:', 'https:'].includes(u.protocol) : u.protocol !== scheme + ':') return false;
  if (host !== '*') { if (host.startsWith('*.')) { const h = host.slice(2); if (u.hostname !== h && !u.hostname.endsWith('.' + h)) return false; } else if (u.hostname !== host) return false; }
  const re = new RegExp('^' + path.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return re.test(u.pathname + u.search);
}

