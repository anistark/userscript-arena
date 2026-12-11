// Trimmed DOM snapshot for the model comparison. Paste into the page and evaluate. Keeps structure, ids, classes, roles, aria labels, data-* attributes and short text. Drops scripts, styles and SVG internals. Collapses long runs of same-tag siblings.
(() => {
  const MAXSIB = 8, MAXTXT = 80, MAXATTR = 80;
  const KEEP = /^(id|class|role|href|type|name|aria-[\w-]+|data-[\w-]+|title|alt|lang|hidden)$/;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
  const prune = (node) => {
    if (node.nodeType === 3) {
      const t = node.textContent.replace(/\s+/g, ' ');
      return t.trim() ? esc(cut(t, MAXTXT)) : '';
    }
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (['script', 'style', 'noscript', 'template', 'link', 'meta', 'iframe', 'canvas'].includes(tag)) return '';
    let attrs = '';
    for (const a of node.attributes) if (KEEP.test(a.name)) attrs += ` ${a.name}="${esc(cut(a.value, MAXATTR))}"`;
    if (tag === 'svg') return `<svg${attrs}/>`;
    const counts = {};
    let out = '';
    for (const k of node.childNodes) {
      if (k.nodeType === 1) {
        counts[k.tagName] = (counts[k.tagName] || 0) + 1;
        if (counts[k.tagName] > MAXSIB) continue;
      }
      out += prune(k);
    }
    const more = Object.entries(counts).filter(([, n]) => n > MAXSIB).map(([t, n]) => `${n - MAXSIB} more <${t.toLowerCase()}>`);
    if (more.length) out += `<!-- ${more.join(', ')} -->`;
    return `<${tag}${attrs}>${out}</${tag}>`;
  };
  return `<!-- URL: ${location.href} | viewport ${innerWidth}x${innerHeight} | scrollY ${Math.round(scrollY)} -->\n` + prune(document.body);
})()
