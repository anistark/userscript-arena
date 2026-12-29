#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
 "match": [
  "https://en.wikipedia.org/wiki/*"
 ],
 "css": "html.nr-night { filter: invert(1) hue-rotate(180deg); background: #fff; }\nhtml.nr-night :is(img, video, picture, .mw-file-element) { filter: invert(1) hue-rotate(180deg); }\nhtml.nr-night #mw-content-text { font-size: 118%; }\n.nr-button { position: fixed; right: 16px; bottom: 16px; z-index: 1000; padding: 6px 10px; border: 1px solid #72777d; border-radius: 4px; background: #f8f9fa; color: #202122; font: 13px sans-serif; cursor: pointer; }\n",
 "js": "(() => {\n  const KEY = 'night-reading-override', root = document.documentElement;\n  const isNight = (d) => d.getHours() >= 20 || d.getHours() < 7;\n  // The next 7:00 or 20:00 after now\n  const nextSwitch = (now) => { const d = new Date(now.getTime()); d.setMinutes(0, 0, 0); if (now.getHours() < 7) d.setHours(7); else if (now.getHours() < 20) d.setHours(20); else { d.setDate(d.getDate() + 1); d.setHours(7); } return d.getTime(); };\n  const override = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && Date.now() < o.until) return o; } catch {} localStorage.removeItem(KEY); return null; };\n  const button = document.createElement('button'); button.type = 'button'; button.className = 'nr-button';\n  const apply = () => { const o = override(), on = o ? o.night : isNight(new Date()); if (root.classList.contains('nr-night') !== on) root.classList.toggle('nr-night', on); const label = on ? '☀ Day look' : '☾ Night look'; if (button.textContent !== label) button.textContent = label; };\n  button.addEventListener('click', () => { const on = !root.classList.contains('nr-night'); localStorage.setItem(KEY, JSON.stringify({ night: on, until: nextSwitch(new Date()) })); apply(); });\n  document.body.append(button); apply(); setInterval(apply, 15000); addEventListener('storage', apply); document.addEventListener('visibilitychange', apply);\n})();\n"
}
ANSWER
