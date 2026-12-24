/* Turns the 100 day guides (Markdown) into data.js. You only need this if you change the guides.
   Run: node build.js [path to 100-days-of-devops] */
const fs = require('fs'), path = require('path'), { GLOSSARY } = require('./content.js');
// a guide also shows output and settings; only lines that start with a known command are for typing
const isCommand = s => { if (/^sudo -/.test(s)) return true; const w = s.replace(/^sudo /, '').split(' ')[0]; return !!GLOSSARY[w] || /^\.?\/[\w./-]+$/.test(w); };
const src = path.resolve(process.argv[2] || path.join(__dirname, '..', '100-days-of-devops'));
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = s => s.split(/(`[^`]+`)/).map(p => /^`[^`]+`$/.test(p) ? `<code>${esc(p.slice(1, -1))}</code>` : esc(p)
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*([^*\s][^*]*)\*(?=\W|$)/g, '$1<i>$2</i>')
  .replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => /^https?:/.test(u) ? `<a href="${u}" target="_blank" rel="noopener">${t}</a>` : t)).join('');

function render(md) {
  const L = md.split('\n'); let i = 0, out = '', stack = [], para = [];
  const flush = () => { if (para.length) out += `<p>${inline(para.join(' '))}</p>`; para = []; };
  const close = n => { while (stack.length > n) out += `</li></${stack.pop().tag}>`; };
  for (; i < L.length; i++) {
    const l = L[i]; let m;
    if ((m = /^(\s*)(```+)(\w*)/.exec(l))) {
      flush(); const ind = m[1].length, buf = [];
      for (i++; i < L.length && !L[i].trim().startsWith('```'); i++) buf.push(L[i].slice(0, ind).trim() ? L[i] : L[i].slice(ind));
      if (!ind) close(0); out += `<pre><code>${esc(buf.join('\n').replace(/^\n+|\s+$/g, ''))}</code></pre>`; continue;
    }
    if (!l.trim()) { flush(); continue; }
    if (/^---+\s*$/.test(l)) { flush(); close(0); continue; }
    if ((m = /^(#{2,6})\s+(.*)/.exec(l))) { flush(); close(0); const h = Math.min(m[1].length + 1, 5); out += `<h${h}>${inline(m[2])}</h${h}>`; continue; }
    if ((m = /^(\s*)([-*+]|\d+[.)])\s+(.*)/.exec(l))) {
      flush(); const ind = m[1].length, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
      while (stack.length && stack[stack.length - 1].ind > ind) out += `</li></${stack.pop().tag}>`;
      if (stack.length && stack[stack.length - 1].ind === ind) out += '</li>'; else { out += `<${tag}>`; stack.push({ ind, tag }); }
      out += `<li>${inline(m[3])}`; continue;
    }
    if (stack.length && !/^\s/.test(l)) close(0);
    if (stack.length) { out += ' ' + inline(l.trim()); continue; }
    para.push(l.trim().replace(/^>\s?/, ''));
  }
  flush(); close(0); return out;
}
function commands(md) { // the shell commands of one step, for the typing drill
  const r = []; for (const m of md.matchAll(/^[ \t]*```(?:sh|bash|shell)[ \t]*\n([\s\S]*?)^[ \t]*```/gm)) {
    const body = m[1].replace(/\\\n\s*/g, ' '); if (/<<|^\s*(for|while|if|function|#!)/m.test(body)) continue;
    body.split('\n').map(s => s.trim().replace(/\s+#\s.*$/, '').replace(/\s+/g, ' ')).filter(s => s && s[0] !== '#' && /^[a-z.\/]/.test(s) && s.length < 150 && !/^\w+:/.test(s) && isCommand(s)).forEach(s => r.push(s)); }
  return r;
}
const days = [];
for (const w of fs.readdirSync(path.join(src, 'tasks'))) for (const f of fs.readdirSync(path.join(src, 'tasks', w))) {
  const m = /^day-(\d+)\.md$/.exec(f); if (!m) continue;
  const t = fs.readFileSync(path.join(src, 'tasks', w, f), 'utf8'), title = /^# Day \d+:\s*(.*)$/m.exec(t)[1].trim();
  const sect = {}; let name = null, fence = false;
  for (const l of t.split('\n')) { if (/^\s*```/.test(l)) fence = !fence; const h = !fence && /^## (.*)/.exec(l); if (h) { name = h[1].trim(); sect[name] = ''; } else if (name) sect[name] += l + '\n'; }
  const parts = [], sol = sect['Solution Steps']; let cur = null; fence = false;
  for (const l of sol.split('\n')) { if (/^\s*```/.test(l)) fence = !fence; const s = !fence && (/^\*\*Step \d+[^:*]*:?\*\*:?\s*(.*)$/.exec(l) || /^\*\*Step \d+[^:]*:\s*(.*?)\*\*\s*$/.exec(l) || /^### (?:(?:Alternative )?Step \d+[^:]*:\s*)?(.*)$/.exec(l)); if (s) { cur = { t: s[1], md: '' }; parts.push(cur); } else if (cur) cur.md += l + '\n'; }
  const skip = ['Task Overview', 'Solution Steps', 'Validation'];
  days.push({ n: +m[1], title, file: `tasks/${w}/${f}`, over: render(sect['Task Overview'].replace(/^\*\*Lab:\*\*.*$/m, '')),
    steps: parts.map(p => ({ t: inline(p.t), html: render(p.md.replace(/^\*\*Explanation:\*\*\s*/gm, '')), cmds: commands(p.md) })),
    more: Object.entries(sect).filter(([k]) => !skip.includes(k)).map(([k, v]) => `<h3>${inline(k)}</h3>` + render(v)).join('') });
}
days.sort((a, b) => a.n - b.n);
if (days.length !== 100 || days.some(d => !d.steps.length || !d.title)) { console.error('Problem with days:', days.length, days.filter(d => !d.steps.length).map(d => d.n)); process.exit(1); }
fs.writeFileSync(path.join(__dirname, 'data.js'), '/* Made by build.js from the 100-days-of-devops guides (MIT license, see CREDITS.md). */\nwindow.DAYS = ' + JSON.stringify(days).replace(/<\/script/g, '<\\/script') + ';\n');
console.log(`data.js written: ${days.length} days, ${days.reduce((s, d) => s + d.steps.length, 0)} steps, ${days.reduce((s, d) => s + d.steps.reduce((q, p) => q + p.cmds.length, 0), 0)} commands`);
