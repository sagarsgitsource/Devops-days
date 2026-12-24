/* Pages, progress and lessons. */
(function () {
'use strict';
const { LABS, prepare } = LABKIT, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const main = $('#main'), KK = 'https://engineer.kodekloud.com/practice';

/* ---------- progress, kept in this browser ---------- */
const KEY = 'd100', blank = () => ({ days: {}, labs: {}, own: {}, prac: {}, act: {}, quiz: {}, todo: {} });
let P = blank(); try { P = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage is blocked: progress lasts until the page closes */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* same */ } };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const active = () => { P.act[iso(new Date())] = 1; save(); };
function streak() { const d = new Date(); let n = 0; if (!P.act[iso(d)]) d.setDate(d.getDate() - 1); while (P.act[iso(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }

/* ---------- finding things ---------- */
const inTopic = (t, n) => (t.also || []).includes(n) || (n >= t.from && n <= t.to && !(t.not || []).includes(n));
const topicOf = n => TOPICS.find(t => inTopic(t, n)), daysOf = t => DAYS.filter(d => inTopic(t, d.n)), basics = t => LABS.filter(l => l.topic === t.id && !l.day), labFor = n => LABS.find(l => l.day === n), labDone = l => P.labs[l.id] || P.own[l.id];
const dayTitle = n => DAYS[n - 1].title;
function nextUp() { // basics of a topic come right before its first day
  for (let n = 1; n <= 100; n++) { const t = topicOf(n); if (n === 8 ? false : !P.days[n]) { const b = basics(t).find(l => !labDone(l)); if (b) return { href: `#/lab/${b.id}`, t: b.title, p: `Basics of ${t.name}. Do this before the KodeKloud questions.`, go: 'Start this lab' }; } if (!P.days[n]) { const pr = P.prac[n]; return { href: `#/day/${n}${pr ? '/do' : ''}`, t: `Day ${n}: ${dayTitle(n)}`, p: PLAIN[n], go: pr ? 'Now do it on KodeKloud' : `Open day ${n}` }; } } return null;
}

/* ---------- explain a command piece by piece ---------- */
function pieces(cmd) {
  const out = []; for (const part of cmd.split(/(\s\|\s|\s&&\s|\s>>?\s)/)) {
    const p = part.trim(); if (!p) continue; if (p === '|') { out.push(['|', 'give the result to the next command']); continue; } if (p === '&&') { out.push(['&&', 'and then, if it worked']); continue; } if (p === '>') { out.push(['>', 'write into this file (replaces it)']); continue; } if (p === '>>') { out.push(['>>', 'add to the end of this file']); continue; }
    const w = p.match(/"[^"]*"|'[^']*'|\S+/g) || []; let i = 0; if (w[0] === 'sudo' && !(w[1] || '').startsWith('-')) { out.push(['sudo', 'as admin']); i = 1; } const c = w[i]; if (!GLOSSARY[c]) { if (w.length && i) out.push([w.slice(i).join(' '), '']); else if (w.length) out.push([p, /^\W?[\/~.\w]+$/.test(p) ? 'a file or program' : '']); continue; } out.push([c, GLOSSARY[c]]); let sub = false;
    for (i++; i < w.length; i++) { const k = w[i], F = FLAGS[c] || {}, [f, v] = k.split(/=(.*)/s); if (!sub && (SUB[c] || {})[k]) { out.push([k, SUB[c][k]]); sub = true; continue; } if (f[0] === '-' && (F[f] || FLAGS['*'][f])) { out.push([v ? k : f, F[f] || FLAGS['*'][f]]); continue; } if (c === 'ssh' && /@/.test(k)) { const [a, b] = k.split('@'); out.push([a + '@', 'log in as this user']); out.push([b, 'on this computer']); continue; } if (c === 'chmod' && /^\d{3,4}$/.test(k)) { out.push([k, 'owner / group / others: 4 read + 2 write + 1 run']); continue; } out.push([k, k === '.' ? 'this folder' : /^-/.test(k) ? 'an option (try --help to read about it)' : '']); }
  }
  const last = []; for (const [a, b] of out) { if (!b && last.length && !last[last.length - 1][1]) last[last.length - 1][0] += ' ' + a; else last.push([a, b]); }
  return `<ul class="pieces">${last.map(([a, b]) => `<li${b ? '' : ' class="you"'}><code>${esc(a)}</code>${b ? esc(b) : 'changes with each task'}</li>`).join('')}</ul>`;
}
const explainError = t => ERRORS.find(([re]) => re.test(t));

/* ---------- pages ---------- */
const PAGES = {};
let live = null; // the terminal on the current page
function render() {
  const [name, ...a] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); const page = name && PAGES[name] ? name : 'home'; live = null; main.className = ''; main.innerHTML = ''; PAGES[page](...a);
  $$('[data-nav]').forEach(n => { if (n.dataset.nav === page) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current'); }); const h = $('h1', main); document.title = (h && page !== 'home' ? h.textContent + ' | ' : '') + 'Day by Day DevOps'; scrollTo(0, 0); if (live) live.focus(); else if (render.again) main.focus({ preventScroll: true }); render.again = true;
}
const missing = () => { main.innerHTML = '<h1>This page does not exist</h1><p><a href="#/">Go back to your path</a></p>'; };

PAGES.home = () => {
  const n = nextUp(), done = Object.keys(P.days).length, fresh = !done && !Object.keys(P.labs).length, wk = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return `<span><i class="${P.act[iso(d)] ? 'on' : ''}"></i>${d.toLocaleDateString('en', { weekday: 'short' })}</span>`; }).join('');
  main.innerHTML = `<div class="card next"><div>${fresh ? '<p class="mute">New here? Start with this. You need no experience.</p>' : '<p class="mute">Your next step</p>'}<h1>${n ? esc(n.t) : 'You finished all 100 days!'}</h1><p>${n ? esc(n.p) : 'Go back to any day to repeat it.'}</p>${n ? `<p style="margin-top:14px"><a class="btn" href="${n.href}">${esc(n.go)}</a></p>` : ''}</div>
  <div><div class="nums"><div><b>${done}</b>of 100 days</div><div><b>${streak()}</b>${streak() === 1 ? 'day' : 'days'} in a row</div></div><div class="week" aria-label="Your last 7 days">${wk}</div></div></div>
  <ol class="path">${TOPICS.map(t => `<li><div><h2><a href="#/topic/${t.id}">${t.name}</a></h2><p>${t.short}</p></div><div><ul class="lab-links">${basics(t).map(l => `<li class="${labDone(l) ? 'done' : ''}"><a href="#/lab/${l.id}">${esc(l.title)}</a></li>`).join('')}${t.id === 'jenkins' ? `<li class="${P.labs.pipeline ? 'done' : ''}"><a href="#/pipeline">Pipeline Playground</a></li>` : ''}</ul><ul class="days">${daysOf(t).map(d => `<li><a href="#/day/${d.n}" title="Day ${d.n}: ${esc(d.title)}" aria-label="Day ${d.n}: ${esc(d.title)}${P.days[d.n] ? ', done' : ''}" class="${P.days[d.n] ? 'done' : P.prac[d.n] ? 'prac' : ''} ${labFor(d.n) ? 'live' : ''}">${d.n}</a></li>`).join('')}</ul></div></li>`).join('')}</ol>
  <ul class="key"><li><i style="border-bottom:3px solid #f2b33d"></i>has a practice server</li><li><i style="background:var(--note)"></i>practised here</li><li><i style="background:var(--ok)"></i>done on KodeKloud</li></ul>
  <section style="margin-top:30px"><h2>Your progress is saved only in this browser</h2><p class="mute">Save a copy sometimes, or to move to another computer.</p><div class="row"><button class="ghost small" id="exp">Save a copy</button><label class="btn ghost small">Load a copy<input type="file" id="imp" accept="application/json,.json" hidden></label><span id="iomsg" role="status"></span></div></section>`;
  $('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(P)], { type: 'application/json' })); a.download = 'devops-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#imp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j || typeof j.days !== 'object' || typeof j.labs !== 'object') throw 0; P = Object.assign(blank(), j); save(); theme(); render(); $('#iomsg').textContent = 'Loaded.'; } catch (x) { $('#iomsg').textContent = 'This file is not a progress copy from this site.'; } };
};

const NET = () => `<div class="net"><div style="--h:#6b7c87"><b>Your computer</b><br>your browser</div><span>→</span><div style="--h:#2f64c4"><b>Jump host</b><code>thor</code>you start here</div><span>ssh →</span><div class="col">${[['stapp01', '#a8540a'], ['stapp02', '#1b7549'], ['stapp03', '#8a41b3'], ['ststor01', '#0b727a']].map(([h, c]) => `<div style="--h:${c}"><b>${SIM.HOSTS[h].label}</b><code>ssh ${SIM.HOSTS[h].user}@${h}</code></div>`).join('')}</div></div>`;
PAGES.topic = id => {
  const t = TOPICS.find(q => q.id === id); if (!t) return missing(); const B = basics(t);
  main.innerHTML = `<p class="crumb"><a href="#/">My path</a></p><h1>${t.name}</h1><div class="two"><section class="idea"><h2>The idea</h2>${t.idea.map(p => `<p>${esc(p)}</p>`).join('')}${id === 'linux' ? NET() : ''}</section><section><h2>Words you will meet</h2><dl class="words">${t.words.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></section></div>
  <section><h2>First: learn the basics by doing</h2><ul class="lab-links">${B.map(l => `<li class="${labDone(l) ? 'done' : ''}"><a href="#/lab/${l.id}">${esc(l.title)}</a></li>`).join('')}${id === 'jenkins' ? `<li class="${P.labs.pipeline ? 'done' : ''}"><a href="#/pipeline">Pipeline Playground</a></li>` : ''}</ul></section>
  <section style="max-width:760px"><h2>Check yourself</h2><div id="quiz"></div></section>
  <section><h2>Then: the KodeKloud questions</h2><ul class="dlist">${daysOf(t).map(d => `<li><a href="#/day/${d.n}"><span class="mute">Day ${d.n}</span><b>${esc(d.title)}</b><span class="tag ${P.days[d.n] ? 'ok' : ''}">${P.days[d.n] ? '✓ done' : P.prac[d.n] ? 'practised' : labFor(d.n) ? 'practice server' : 'drill'}</span><span class="mute">${esc(PLAIN[d.n])}</span></a></li>`).join('')}</ul></section>`;
  t.quiz.forEach((q, i) => { const f = document.createElement('fieldset'); f.className = 'q'; f.innerHTML = `<legend>${i + 1}. ${esc(q.q)}</legend>${q.o.map((o, k) => `<button type="button" data-k="${k}">${esc(o)}</button>`).join('')}<p role="status"></p>`; f.onclick = e => { const k = e.target.dataset.k; if (k === undefined) return; const ok = +k === q.a; e.target.className = ok ? 'right' : 'wrong'; $('p', f).textContent = ok ? 'Right. ' + q.y : 'Not this one. Try again.'; if (ok) { $$('button', f).forEach(b => { b.disabled = true; }); active(); } else e.target.disabled = true; }; $('#quiz').append(f); });
};

/* ---------- labs ---------- */
async function labView(root, l, own) {
  root.innerHTML = `<div class="lab"><div class="side"><p class="crumb">${l.day ? `<a href="#/day/${l.day}">Day ${l.day}</a>` : `<a href="#/topic/${l.topic}">${TOPICS.find(t => t.id === l.topic).name}</a>`}, ${own ? 'on your own' : 'with help'}</p><h1>${esc(l.title)}</h1><p id="goal"></p><div class="ticket"><h3>${own ? 'Your task (new names, no steps)' : 'The task'}</h3><ul id="tk"></ul></div><div id="steps"></div></div>
  <div class="stage"><div class="where" id="where"></div><div id="term"></div><div id="exp" class="explain" role="status" hidden></div><div class="under row"><button id="chk">Check my work</button><button class="ghost" id="again">Start over</button><a class="btn ghost" href="#/lab/${l.id}${own ? '' : '/own'}">${own ? 'Show me the steps' : 'Try without help'}</a></div><div id="res" role="status"></div></div></div>`;
  const term = new Terminal($('#term'), $('#where'), rec => after(rec)); live = term; let def, world, shell, idx = 0, from = 0, open = !l.day, won = false, shown = 0;
  ({ def, world, shell } = await prepare(l, own, term.ui)); if (live !== term) return; term.write(own ? 'Type commands to solve the task. Then press "Check my work".\n' : 'Follow the steps on the left. Type the command here and press Enter.\n', 'tip'); term.attach(shell); term.focus();
  $('#goal').textContent = def.goal; $('#tk').innerHTML = def.ticket.map(t => `<li>${esc(t)}</li>`).join('');
  const sub = s => { try { const r = s.sub && s.sub(world); return r && r[1] ? `<p class="mute">Here, <code>${esc(r[0])}</code> is <code>${esc(r[1])}</code></p>` : ''; } catch (e) { return ''; } };
  const draw = () => {
    if (own) { const srv = [...new Set((def.ticket.join(' ') + def.steps.map(s => s.cmd).join(' ')).match(/stapp0\d|ststor01/g) || [])]; $('#steps').innerHTML = `${srv.length ? `<div class="scroll"><table><tr><th>Server</th><th>User</th><th>Password</th></tr>${srv.map(h => `<tr><td>${SIM.HOSTS[h].label}<br><code>${h}</code></td><td>${SIM.HOSTS[h].user}</td><td><code>${esc(SIM.HOSTS[h].pw)}</code></td></tr>`).join('')}</table></div>` : ''}<details><summary>I am stuck, give me a hint</summary><ol>${def.steps.map(s => `<li>${esc(s.t)}</li>`).join('')}</ol></details>`; return; }
    $('#steps').innerHTML = `<ol class="guide">${def.steps.map((s, i) => i !== idx ? `<li data-n="${i + 1}" class="${i < idx ? 'ok' : ''}">${esc(s.t)}</li>` : `<li data-n="${i + 1}" class="now"><b>${esc(s.t)}</b><p>${esc(s.why)}</p>${open ? `<div class="cmdline"><pre>${esc(s.cmd)}</pre></div>${sub(s)}${pieces(s.cmd)}${s.body ? `<div class="filebox"><div class="row"><b>${esc(s.file)}</b><button class="ghost small" id="cp">Copy the text</button></div><pre>${esc(s.body)}</pre><p class="mute">Type it yourself if you can, that is how you learn it. Or copy it, press i in vi, and paste with Ctrl+V. A file that already has text: delete the old lines first with dd.</p></div>` : ''}` : '<button class="ghost small" id="sh">Show me the command</button>'} <button class="ghost small" id="sk">Skip</button></li>`).join('')}</ol>`;
    const b = $('#sh'); if (b) b.onclick = () => { open = true; shown++; draw(); term.focus(); }; const c = $('#cp'); if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(def.steps[idx].body); c.textContent = 'Copied'; } catch (e) { const r = document.createRange(); r.selectNodeContents($('.filebox pre')); getSelection().removeAllRanges(); getSelection().addRange(r); c.textContent = 'Selected. Press Ctrl+C'; } if (!String(getSelection())) term.focus(); }; const k = $('#sk'); if (k) k.onclick = () => { idx++; open = !l.day; from = world.log.length; draw(); term.focus(); };
    const cur = $('.guide .now'); if (cur && matchMedia('(min-width: 901px)').matches && idx > 0) cur.scrollIntoView({ block: 'nearest' });
  };
  const safe = f => { try { return !!f(); } catch (e) { return false; } }, allOk = () => def.checks.every(c => safe(() => c.ok(world)));
  const win = () => { if (won) return; won = true; (own ? P.own : P.labs)[l.id] = 1; if (l.day) P.prac[l.day] = 1; active(); const sib = basics(TOPICS.find(t => t.id === l.topic)), nx = sib[sib.indexOf(l) + 1]; const links = l.day ? (own ? `<a class="btn" href="#/day/${l.day}/do">Now do it on KodeKloud</a>` : `<a class="btn" href="#/lab/${l.id}/own">Do it again on your own</a> <a class="btn ghost" href="#/day/${l.day}/do">Go to KodeKloud</a>`) : (own ? (nx ? `<a class="btn" href="#/lab/${nx.id}">Next: ${esc(nx.title)}</a>` : `<a class="btn" href="#/topic/${l.topic}">On to the KodeKloud questions</a>`) : `<a class="btn" href="#/lab/${l.id}/own">Do it again on your own</a>${nx ? ` <a class="btn ghost" href="#/lab/${nx.id}">Next: ${esc(nx.title)}</a>` : ` <a class="btn ghost" href="#/topic/${l.topic}">Back to the topic</a>`}`); $('#res').innerHTML = `<div class="win"><h2>Solved</h2><p>${own ? 'You did this without steps. That means you understand it.' : 'Now repeat it with other names and without steps. That is when it stays in your head.'}</p><div class="row">${links}</div></div>`; $('#res').scrollIntoView({ block: 'nearest' }); };
  const after = rec => {
    const e = rec.code !== 0 && rec.err || /UNREACHABLE|FAILED!|ImagePull|CrashLoop/.test(rec.out) ? explainError(`${rec.line.includes('docker') ? 'docker ' : ''}${rec.err} ${rec.out.slice(0, 3000)}`) : null; $('#exp').hidden = !e; if (e) $('#exp').innerHTML = `<p><b>What this message means:</b> ${esc(e[1])} <b>Try:</b> ${esc(e[2])}</p>`;
    const i0 = idx; while (idx < def.steps.length && safe(() => def.steps[idx].ok(world, from))) { idx++; from = world.log.length - 1; } if (idx !== i0) { open = !l.day; draw(); }
    if (!own && (idx >= def.steps.length) && allOk()) win();
  };
  $('#chk').onclick = () => { if (allOk()) { won = false; win(); return; } $('#res').innerHTML = `<ul class="res">${def.checks.map(c => { const ok = safe(() => c.ok(world)); return `<li class="${ok ? 'y' : 'n'}">${ok ? '✓' : '✗'} ${esc(c.t)}${ok ? '' : ' (not yet)'}</li>`; }).join('')}</ul>`; $('#res').scrollIntoView({ block: 'nearest' }); };
  $('#again').onclick = () => labView(root, l, own); draw();
}
PAGES.lab = (id, own) => { const l = LABS.find(q => q.id === id); if (!l) return missing(); main.className = 'wide'; labView(main, l, own === 'own'); };
PAGES.free = async () => {
  main.innerHTML = `<h1>Free practice</h1><p>All servers, no task. Try anything. Type <code>help</code> to see the commands you can use here. Reload the page to get fresh servers.</p><div class="where" id="where"></div><div id="term"></div><div id="exp" class="explain" role="status" hidden></div><h2 style="margin-top:24px">Who logs in where</h2>${SRV()}`;
  const world = SIM.makeWorld(), t = new Terminal($('#term'), $('#where'), r => { const e = r.code && r.err ? explainError((r.line.includes('docker') ? 'docker ' : '') + r.err) : null; $('#exp').hidden = !e; if (e) $('#exp').innerHTML = `<p><b>What this message means:</b> ${esc(e[1])} <b>Try:</b> ${esc(e[2])}</p>`; }); t.attach(new SIM.Shell(world, t.ui)); live = t;
};
const SRV = () => `<div class="scroll"><table><tr><th>Server</th><th>What it is</th><th>Log in with</th><th>Password</th></tr>${['jumphost', 'stapp01', 'stapp02', 'stapp03', 'ststor01'].map(h => `<tr><td><code>${h}</code></td><td>${SIM.HOSTS[h].label}</td><td>${h === 'jumphost' ? 'You are already there, as <code>thor</code>' : `<code>ssh ${SIM.HOSTS[h].user}@${h}</code>`}</td><td><code>${esc(SIM.HOSTS[h].pw)}</code></td></tr>`).join('')}</table></div><p class="mute">These are the practice values of this site. In KodeKloud, always read the user names and passwords in the lab itself, because they can change.</p>`;

/* ---------- days ---------- */
PAGES.day = (ns, tab) => {
  const n = +ns, d = DAYS[n - 1]; if (!d) return missing(); const t = topicOf(n), l = labFor(n); tab = ['practise', 'do'].includes(tab) ? tab : 'learn';
  main.innerHTML = `<p class="crumb"><a href="#/">My path</a> / <a href="#/topic/${t.id}">${t.name}</a></p><h1>Day ${n}: ${esc(d.title)}</h1><nav class="tabs" aria-label="Steps of this day">${[['learn', '1. Understand', ''], ['practise', '2. Practise here', '/practise'], ['do', '3. Do it on KodeKloud', '/do']].map(([k, a, u]) => `<a href="#/day/${n}${u}" ${k === tab ? 'aria-current="page"' : ''}>${a}</a>`).join('')}</nav><div id="body"></div>`;
  const body = $('#body'), nb = basics(t).filter(b => !labDone(b));
  if (tab === 'learn') {
    body.innerHTML = `<p class="plain">${esc(PLAIN[n])}</p>${nb.length ? `<p>New to ${t.name}? First do the short basics: ${nb.slice(0, 2).map(b => `<a href="#/lab/${b.id}">${esc(b.title)}</a>`).join(', ')}.</p>` : ''}<div class="row" style="margin-bottom:22px"><a class="btn" href="#/day/${n}/practise">Practise it now</a><span class="mute">or read the steps first</span></div>
    <h2>The steps</h2><p class="mute">From a community guide. Names, ports and passwords can be different in your KodeKloud lab. Always use the values from your own task.</p><ol class="steps">${d.steps.map(s => `<li><h3>${s.t}</h3>${s.html}${s.cmds.length && s.cmds.length < 7 ? `<details><summary>What does each piece mean?</summary>${s.cmds.map(c => pieces(c)).join('')}</details>` : ''}</li>`).join('')}</ol>
    <details><summary>The full task description of the guide</summary>${d.over}</details>${d.more ? `<details><summary>More background, for later</summary>${d.more}</details>` : ''}${refs(d)}`;
  } else if (tab === 'practise') {
    if (l) body.innerHTML = `<p class="plain">${esc(PLAIN[n])}</p><p>This day has a practice server. You type real commands, and nothing can break.</p><div class="row"><a class="btn" href="#/lab/${l.id}">Start with help</a><a class="btn ghost" href="#/lab/${l.id}/own">Try on your own</a></div><p class="mute" style="margin-top:14px">${P.labs[l.id] ? '✓ Done with help. ' : ''}${P.own[l.id] ? '✓ Done on your own.' : ''}</p><h2 style="margin-top:30px">Or: type the commands from memory</h2><div id="drill"></div>`;
    else body.innerHTML = `<p class="plain">${esc(PLAIN[n])}</p><p>${t.id === 'jenkins' ? 'This task is mostly clicking on the Jenkins website, so there is no practice server for it. Learn the order of the steps here. <a href="#/pipeline">In the Pipeline Playground</a> you can practise pipelines.' : 'There is no practice server for this day yet. Learn the order of the steps, and type the commands from memory.'}</p><h2>Put the steps in order</h2><div id="order" class="order"></div><h2 style="margin-top:30px">Type the commands from memory</h2><div id="drill"></div>`;
    if (!l) order($('#order'), d); drill($('#drill'), d);
  } else {
    const items = ['Open the task on KodeKloud and read all of it, slowly. Read it twice.', 'Write down: which server, which names, which ports, which user.', ...(['linux', 'git', 'docker'].includes(t.id) && n !== 23 ? ['Log in to the right server with ssh. Check the prompt: am I in the right place?'] : t.id === 'kubernetes' ? ['Stay on the jump host. kubectl works there. No ssh is needed.'] : t.id === 'terraform' ? ['Open the terminal in the folder /home/bob/terraform. Write everything in main.tf, unless the task names other files.'] : t.id === 'jenkins' ? ['Open Jenkins with the button at the top of the lab, and log in with the user from the task.'] : ['Stay on the jump host and go to the folder that the task names.']), 'Do the steps with YOUR values from the task, not the ones from the guide.', 'Check your work before you submit: look at the file, the status, or the list.', 'Press "Check" in KodeKloud. If it fails, read the message. It tells you which part is wrong.'];
    const td = P.todo[n] = P.todo[n] || {};
    body.innerHTML = `<p class="plain">${esc(PLAIN[n])}</p><p>${P.prac[n] ? 'You have practised this. Now do the real one.' : `You have not practised this yet. <a href="#/day/${n}/practise">Practise first</a>, it saves time.`}</p><p><a class="btn" href="${KK}" target="_blank" rel="noopener">Open KodeKloud</a></p><ul class="todo">${items.map((x, i) => `<li><label><input type="checkbox" data-i="${i}" ${td[i] ? 'checked' : ''}><span>${esc(x)}</span></label></li>`).join('')}</ul>
    <div class="row" style="margin:18px 0"><button id="fin">${P.days[n] ? '✓ Done on KodeKloud (click to undo)' : 'I solved it on KodeKloud'}</button>${n < 100 ? `<a class="btn ghost" href="#/day/${n + 1}">Day ${n + 1}</a>` : ''}</div><p class="mute">KodeKloud counts only the work you do on KodeKloud. This button is for your own list.</p><details><summary>It failed. What now?</summary><ol><li>Did you do it on the right server? Type <code>hostname</code>.</li><li>Compare every name with the task, letter by letter.</li><li>Is the service running? Did you restart it after a change?</li><li>"All servers" means all of them. Did you miss one?</li><li>Paste the error into <a href="#/errors">Error help</a>.</li></ol></details>${refs(d)}`;
    body.onchange = e => { if (e.target.dataset.i) { td[e.target.dataset.i] = e.target.checked; save(); } }; $('#fin').onclick = () => { if (P.days[n]) { delete P.days[n]; save(); } else { P.days[n] = iso(new Date()); active(); } PAGES.day(n, 'do'); };
  }
};
const refs = d => { const z = String(d.n).padStart(3, '0'), y = String(d.n).padStart(2, '0'); return `<h3 style="margin-top:26px">How other people solved it (GitHub)</h3><ul><li><a target="_blank" rel="noopener" href="https://github.com/kodekloudhub/100-days-of-devops/blob/main/${d.file}">kodekloudhub, day ${d.n}</a> (the guide shown here)</li><li><a target="_blank" rel="noopener" href="https://github.com/imShakil/100-Days-Of-DevOps-Challenge-KodeKloud/blob/main/days/${z}.md">imShakil, day ${d.n}</a> (shows the full question)</li><li><a target="_blank" rel="noopener" href="https://github.com/MiqdadProjects/kodekloud-eng-100-days-devops/tree/main/DAY${y}">MiqdadProjects, day ${d.n}</a></li></ul>`; };

function order(el, d) {
  const S = d.steps.slice(0, 7).map(s => s.t); let k = 0; const mix = S.map((s, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]); if (mix.every((v, i) => v === i)) mix.reverse();
  el.innerHTML = `<p class="mute">Click the step that comes first, then the second, and so on.</p>${mix.map(i => `<button type="button" data-i="${i}">${S[i]}</button>`).join('')}<p role="status"></p>`;
  el.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const i = +b.dataset.i; if (S[i] === S[k]) { b.className = 'right'; b.disabled = true; b.textContent = `${++k}. ${b.textContent}`; $('p[role]', el).textContent = k === S.length ? 'All in the right order.' : ''; if (k === S.length) { P.prac[d.n] = 1; active(); } } else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); $('p[role]', el).textContent = 'Not yet. Another step comes before this one.'; } };
}
function drill(el, d) {
  const Q = []; for (const s of d.steps) if (s.cmds.length && s.cmds.length < 5) Q.push({ t: s.t, a: s.cmds }); const L = Q.slice(0, 8); let i = 0; if (!L.length) { el.innerHTML = '<p>This task has no commands to type. It is done by clicking in the browser.</p>'; return; }
  const norm = s => s.trim().replace(/\s+/g, ' ').replace(/["']/g, '"').replace(/^sudo /, ''), ssh = s => /^ssh \S+@\S+$/.test(s);
  const show = () => {
    if (i >= L.length) { P.prac[d.n] = 1; active(); el.innerHTML = `<p class="good">Finished: ${L.length} steps.</p><div class="row"><a class="btn" href="#/day/${d.n}/do">Now do it on KodeKloud</a><button class="ghost" id="re">Repeat</button></div>`; $('#re', el).onclick = () => { i = 0; show(); }; return; }
    const q = L[i]; el.innerHTML = `<form class="drill"><p class="mute">${i + 1} of ${L.length}</p><p class="ask">${q.t}</p><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type the command"><div class="row"><button>Check</button><button type="button" class="ghost" id="hint">Hint</button><button type="button" class="ghost" id="ans">Show the answer</button></div><div role="status" style="margin-top:12px"></div></form>`;
    const f = $('form', el), inp = $('input', el), msg = $('[role=status]', el); let ok = false; const next = () => { i++; show(); const x = $('input', el); if (x) x.focus(); }, reveal = h => { ok = true; msg.innerHTML = `${h}<pre>${esc(q.a.join('\n'))}</pre>${q.a.map(pieces).join('')}<button type="submit">Next</button>`; };
    $('#hint', el).onclick = () => { const w = q.a[0].split(' '); msg.innerHTML = `<p>It starts with <code>${esc(w.slice(0, w[0] === 'sudo' || SUB[w[0]] ? 2 : 1).join(' '))}</code> and has ${w.length} parts.</p>`; inp.focus(); }; $('#ans', el).onclick = () => { reveal(''); };
    f.onsubmit = e => { e.preventDefault(); if (ok) return next(); const v = norm(inp.value); if (!v) return; if (q.a.some(a => norm(a) === v || (ssh(norm(a)) && ssh(v)))) { reveal('<p class="good">Right.</p>'); return; } const best = q.a.map(a => norm(a).split(' ')).sort((a, b) => b.filter(w => v.split(' ').includes(w)).length - a.filter(w => v.split(' ').includes(w)).length)[0], have = best.filter(w => v.split(' ').includes(w)); msg.innerHTML = `<p class="oops">Not the same as the guide.</p><p>${have.length ? `Correct so far: ${have.map(w => `<code>${esc(w)}</code>`).join(' ')}. ` : ''}${best.length - have.length} part${best.length - have.length === 1 ? '' : 's'} missing or different. There can be other correct ways too.</p>`; };
  }; show();
}

/* ---------- help pages ---------- */
PAGES.commands = () => {
  main.innerHTML = `<h1>Commands</h1><p>Search for a command, or for what you want to do, like "copy" or "port".</p><p style="max-width:460px"><input type="text" id="s" placeholder="for example: container" aria-label="Search commands"></p><div class="cmds" id="list"></div><h2 style="margin-top:30px">vi on one page</h2><div class="scroll" style="max-width:520px"><table>${VI.map(([a, b]) => `<tr><td><code>${esc(a)}</code></td><td>${esc(b)}</td></tr>`).join('')}</table></div>`;
  const draw = () => { const q = $('#s').value.trim().toLowerCase(); const H = Object.entries(GLOSSARY).map(([c, m]) => { const all = [...Object.entries(SUB[c] || {}), ...Object.entries(FLAGS[c] || {})], self = !q || `${c} ${m}`.toLowerCase().includes(q), sub = all.filter(([a, b]) => self || `${a} ${b}`.toLowerCase().includes(q)); return self || sub.length ? `<div><code>${c}</code> ${esc(m)}${sub.length ? `<dl>${sub.map(([a, b]) => `<div><dt><code>${esc(a)}</code></dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : ''}</div>` : ''; }).join(''); $('#list').innerHTML = H || '<p>Nothing found. Try a shorter word.</p>'; }; $('#s').oninput = draw; draw();
};
PAGES.errors = () => {
  main.innerHTML = `<h1>Error help</h1><p>Paste the red text from your terminal. It works for KodeKloud too. Nothing is sent anywhere.</p><p><textarea id="e" rows="5" style="font-family:var(--mono);max-width:860px" aria-label="Error text" placeholder="bash: sl: command not found"></textarea></p><div id="o" role="status"></div><h2 style="margin-top:28px">When SSH does not work</h2><ol><li>Read your prompt. Are you on the jump host? You can only start from there.</li><li>Check the pair of user and server. Each server has its own user.</li><li>Type the full word <code>yes</code> when it asks about the fingerprint.</li><li>The password stays invisible. Big and small letters matter.</li><li>Finished on one server? Type <code>exit</code> before you go to the next one.</li></ol>${SRV()}`;
  $('#e').oninput = e => { const v = e.target.value.trim(), r = v && explainError(v); $('#o').innerHTML = !v ? '' : r ? `<div class="explain" style="max-width:860px"><p><b>It means:</b> ${esc(r[1])}</p><p><b>Try:</b> ${esc(r[2])}</p></div>` : '<p>I do not know this message. Look for the words "error", "failed" or "denied" in it, and paste only that line.</p>'; };
};

/* ---------- Jenkins ---------- */
const JF = `pipeline {
    agent any
    stages {
        stage('Build') {
            steps {
                echo 'Packing the website'
                sh 'mkdir -p site'
                sh 'echo Welcome > site/index.html'
            }
        }
        stage('Deploy') {
            steps {
                echo 'Putting it on the server'
                sh 'ls site'
            }
        }
    }
}
`;
function parseJenkins(src) { // returns {stages:[{name, steps:[[kind,text]]}]} or throws a friendly message
  const T = []; const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'''([\s\S]*?)'''|"""([\s\S]*?)"""|'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|([{}()])|([^\s{}()'"]+)|(['"])/g; let m; const line = i => src.slice(0, i).split('\n').length;
  while ((m = re.exec(src))) { const s = m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4]; if (m[7]) throw `Line ${line(m.index)}: a quote is not closed.`; if (s !== undefined) T.push({ s, l: line(m.index) }); else if (m[5] || m[6]) T.push({ w: m[5] || m[6], l: line(m.index) }); }
  let p = 0; const at = () => T[p] ? `Line ${T[p].l}` : 'At the end', eat = w => { if (!T[p] || T[p].w !== w) throw `${at()}: "${w}" is missing here.`; p++; };
  const skip = () => { let d = 0; do { if (!T[p]) throw 'At the end: a closing } is missing.'; if (T[p].w === '{') d++; if (T[p].w === '}') d--; p++; } while (d); };
  if (!T[0] || T[0].w !== 'pipeline') throw 'A Jenkinsfile starts with: pipeline {'; p++; eat('{'); let agent = false, stages = null;
  while (T[p] && T[p].w !== '}') { const w = T[p].w; if (w === 'agent') { agent = true; p++; if (T[p] && T[p].w === '{') skip(); else p++; } else if (w === 'stages') { p++; eat('{'); stages = []; while (T[p] && T[p].w !== '}') { eat('stage'); eat('('); if (!T[p] || T[p].s === undefined) throw `${at()}: the stage needs a name in quotes, like stage('Test')`; const st = { name: T[p++].s, steps: [] }; eat(')'); eat('{'); let has = false; while (T[p] && T[p].w !== '}') { if (T[p].w === 'steps') { has = true; p++; eat('{'); while (T[p] && T[p].w !== '}') { const k = T[p].w; if (k !== 'sh' && k !== 'echo') throw `${at()}: this playground knows only sh and echo inside steps, not "${k || T[p].s}".`; p++; const b = T[p] && T[p].w === '('; if (b) p++; if (!T[p] || T[p].s === undefined) throw `${at()}: ${k} needs text in quotes.`; st.steps.push([k, T[p++].s]); if (b) eat(')'); } eat('}'); } else { p++; if (T[p] && T[p].w === '{') skip(); } } eat('}'); if (!has) throw `Stage "${st.name}" has no steps { } block.`; stages.push(st); } eat('}'); } else { p++; if (T[p] && T[p].w === '{') skip(); } }
  eat('}'); if (!agent) throw 'The line "agent any" is missing. It says which computer does the work.'; if (!stages || !stages.length) throw 'There is no stage. Add stages { stage(\'Build\') { steps { ... } } }'; return stages;
}
PAGES.pipeline = () => {
  const goals = [['Press "Build now" and watch the stages.', r => r.ok], ['Add a stage called Test between Build and Deploy. Its step: sh \'grep Welcome site/index.html\'', r => { const n = r.st.map(s => s.name); return r.ok && n.indexOf('Test') === n.indexOf('Build') + 1 && n.indexOf('Test') < n.indexOf('Deploy'); }], ['Now break it: change the test to look for the word Goodbye. See what happens to Deploy.', r => { const i = r.st.findIndex(s => s.name === 'Test'); return i > 0 && r.st[i].res === 'fail' && r.st.slice(i + 1).some(s => s.res === 'skip'); }], ['Repair it, so that all stages are green again.', r => r.ok && r.st.length > 2]]; let g = 0, builds = 0;
  main.innerHTML = `<p class="crumb"><a href="#/topic/jenkins">Jenkins</a></p><h1>Pipeline Playground</h1><p>On the left is a Jenkinsfile: the list of steps for the robot. <code>stage</code> is one part with a name. <code>sh</code> runs a Linux command. <code>echo</code> prints a message.</p><div class="two"><div><textarea class="code" id="jf" spellcheck="false" aria-label="Jenkinsfile"></textarea><div class="row" style="margin-top:10px"><button id="go">Build now</button><button class="ghost" id="rs">Put back the first version</button></div></div><div><div class="ticket"><h3>Your tasks</h3><ol class="guide" id="gl"></ol></div><div id="out" role="status"></div></div></div>`;
  const ta = $('#jf'); ta.value = JF; ta.onkeydown = e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); } }; const list = () => { $('#gl').innerHTML = goals.map((x, i) => `<li data-n="${i + 1}" class="${i < g ? 'ok' : i === g ? 'now' : ''}">${esc(x[0])}</li>`).join(''); }; list(); $('#rs').onclick = () => { ta.value = JF; };
  $('#go').onclick = async () => {
    const out = $('#out'); let st; try { st = parseJenkins(ta.value); } catch (e) { if (typeof e !== 'string') throw e; out.innerHTML = `<div class="explain"><p><b>Jenkins cannot read the file.</b> ${esc(e)}</p></div>`; return; }
    let log = `Started by you\nBuild #${++builds}\n`, bad = false; const sh = new SIM.Shell(SIM.makeWorld(), { write: t => { log += t; }, clear() {}, prompt: async () => null, edit: async () => {} });
    for (const s of st) { if (bad) { s.res = 'skip'; log += `[${s.name}] skipped, because an earlier stage failed\n`; continue; } s.res = 'ok'; log += `[${s.name}]\n`; for (const [k, t] of s.steps) { if (k === 'echo') { log += t + '\n'; continue; } for (const c of t.split('\n').map(z => z.trim()).filter(Boolean)) { log += '+ ' + c + '\n'; const x = /^exit\s+(\d+)$/.exec(c); let code = x ? +x[1] : 0; if (!x) { const r = await sh.enter(c); code = r ? r.code : 0; } if (code) { bad = true; s.res = 'fail'; log += `ERROR: script returned exit code ${code}\n`; break; } } if (bad) break; } }
    log += `Finished: ${bad ? 'FAILURE' : 'SUCCESS'}\n`; out.innerHTML = `<div class="stages">${st.map(s => `<div class="${s.res === 'skip' ? 'skip2' : s.res}">${esc(s.name)}<small>${{ ok: '✓ passed', fail: '✗ failed', skip: 'skipped' }[s.res]}</small></div>`).join('')}</div><h3>Console output</h3><pre>${esc(log)}</pre>`; if (g < goals.length && goals[g][1]({ ok: !bad, st })) { g++; list(); active(); if (g === goals.length) { P.labs.pipeline = 1; save(); out.insertAdjacentHTML('afterbegin', '<div class="win"><h2>Solved</h2><p>You can write a pipeline and you know why a failed test protects the users.</p><a class="btn" href="#/topic/jenkins">Back to Jenkins</a></div>'); } }
  };
};

PAGES.credits = () => {
  main.innerHTML = `<h1>Credits</h1><p>This is a personal study site. It is not made by KodeKloud. The challenges are by <a href="https://kodekloud.com" target="_blank" rel="noopener">KodeKloud</a>.</p><p>The step-by-step guides of the 100 days come from <a href="https://github.com/kodekloudhub/100-days-of-devops" target="_blank" rel="noopener">kodekloudhub/100-days-of-devops</a>, Copyright (c) 2024 100 Days of DevOps Contributors, MIT License. The full license text is in the file <a href="CREDITS.md">CREDITS.md</a>.</p><p>Also linked: <a href="https://github.com/imShakil/100-Days-Of-DevOps-Challenge-KodeKloud" target="_blank" rel="noopener">imShakil</a> and <a href="https://github.com/MiqdadProjects/kodekloud-eng-100-days-devops" target="_blank" rel="noopener">MiqdadProjects</a>.</p>`;
};

/* ---------- theme ---------- */
const dark = () => P.theme ? P.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
function theme() { if (P.theme) document.documentElement.dataset.theme = P.theme; $('#theme').textContent = dark() ? 'Light theme' : 'Dark theme'; }
$('#theme').onclick = () => { P.theme = dark() ? 'light' : 'dark'; save(); theme(); }; matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme); theme();
$('.skip').onclick = e => { e.preventDefault(); main.focus(); };
addEventListener('hashchange', render); render();
})();
