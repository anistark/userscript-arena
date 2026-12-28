// Clipboard stub shared by the scorer and the preview tool, so a script behaves the same in both.
// Headless Chrome refuses real clipboard writes from synthetic clicks on an unfocused page. This replaces them with a recorder.
// Install it in a world (main or the content script's isolated world) before the script runs. Every copy is pushed to window.__uaClip in that world.
// Covers navigator.clipboard.writeText, navigator.clipboard.write (text/plain items) and document.execCommand('copy').
// execCommand('copy') fires a real 'copy' event first, so handlers that call clipboardData.setData are honoured, then falls back to the
// selected text of the focused input or textarea, then the page selection.
export const CLIP_STUB = `(() => {
  if (window.__uaClip) return true;
  const log = window.__uaClip = [];
  const rec = (t, via) => { log.push({ text: String(t), via }); };
  if (navigator.clipboard) {
    navigator.clipboard.writeText = async (t) => { rec(t, 'clipboard.writeText'); };
    navigator.clipboard.write = async (items) => {
      for (const it of items || []) {
        try { rec(it.types.includes('text/plain') ? await (await it.getType('text/plain')).text() : '[' + it.types.join(',') + ']', 'clipboard.write'); }
        catch { rec('[unreadable item]', 'clipboard.write'); }
      }
    };
  }
  const origExec = document.execCommand;
  document.execCommand = function (cmd) {
    if (String(cmd).toLowerCase() !== 'copy') return origExec.apply(document, arguments);
    let set = null;
    try {
      const dt = new DataTransfer();
      const ev = new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true });
      (document.activeElement || document).dispatchEvent(ev);
      if (ev.defaultPrevented && dt.getData('text/plain')) set = dt.getData('text/plain');
    } catch {}
    const a = document.activeElement;
    const field = a && typeof a.value === 'string' && typeof a.selectionStart === 'number' ? a.value.slice(a.selectionStart, a.selectionEnd) || a.value : '';
    rec(set ?? (field || String(getSelection())), 'execCommand');
    return true;
  };
  return true;
})()`;

// Opt-in for a check whose site has a copy button of its own (`export const pageCopies = true` in tasks/<id>/check.mjs). A script
// may change what that button copies, or press it, and then the page does the copying. PAGE_COPIES goes in the page's own world
// after CLIP_STUB and tells the script's world about each copy. HEAR_PAGE_COPIES goes in the script's world after CLIP_STUB and
// adds them to its log, marked by: 'page'. One log keeps them in the order they happened, and the last copy is what a reader pastes.
export const PAGE_COPIES = `(() => {
  const log = window.__uaClip;
  log.push = (e) => { Array.prototype.push.call(log, e); document.dispatchEvent(new CustomEvent('ua-page-copy', { detail: JSON.stringify(e) })); return log.length; };
  return true;
})()`;
export const HEAR_PAGE_COPIES = `(() => {
  document.addEventListener('ua-page-copy', (e) => { window.__uaClip.push({ ...JSON.parse(e.detail), by: 'page' }); });
  return true;
})()`;

export const CLIP_READ = `(window.__uaClip || []).slice()`;
