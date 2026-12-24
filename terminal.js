/* The black window: shows the simulated shell, the vi/nano editor, and the "where am I" strip. */
(function () {
'use strict';
const COLOR = { jumphost: '#2f64c4', stapp01: '#a8540a', stapp02: '#1b7549', stapp03: '#8a41b3', ststor01: '#0b727a', 'iac-server': '#6b5d00' };
const colorOf = h => COLOR[h] || '#bd2d5b';
const nameOf = h => SIM.HOSTS[h] ? SIM.HOSTS[h].label : 'Inside a container';
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

class Terminal {
  /* onRun(record) is called after each command */
  constructor(box, where, onRun) {
    this.box = box; this.where = where; this.onRun = onRun; this.hist = []; this.hi = 0; this.waiting = null; this.queue = [];
    box.className = 'term'; box.innerHTML = ''; box.setAttribute('role', 'log'); box.setAttribute('aria-label', 'Practice terminal');
    this.out = mk('div', 'out'); this.line = mk('div', 'in'); this.ps = mk('span'); this.input = mk('input');
    Object.assign(this.input, { type: 'text', autocomplete: 'off', spellcheck: false }); this.input.setAttribute('autocapitalize', 'off'); this.input.setAttribute('autocorrect', 'off'); this.input.setAttribute('aria-label', 'Type a command and press Enter');
    this.line.append(this.ps, this.input); box.append(this.out, this.line);
    box.addEventListener('click', () => { if (!String(getSelection())) this.focus(); });
    this.input.addEventListener('keydown', e => this.key(e));
    this.input.addEventListener('paste', e => { const t = (e.clipboardData || window.clipboardData).getData('text').replace(/\s+$/, ''); if (/\n/.test(t)) { e.preventDefault(); const [a, ...r] = t.split(/\r?\n/); this.input.value += a; this.queue = r; this.submit(); } });
    this.ui = {
      write: (t, cls) => this.write(t, cls), clear: () => { this.out.textContent = ''; },
      prompt: (t, hidden) => new Promise(ok => { this.waiting = { ok, hidden, t }; this.ps.textContent = t; this.ps.className = 'ask'; this.input.className = hidden ? 'secret' : ''; this.input.value = ''; this.show(true); if (hidden && !this.toldHidden) { this.toldHidden = true; this.write('(Your typing is hidden here. That is normal. Type the password and press Enter.)\n', 'tip'); } this.end(); if (this.queue.length && !hidden) { this.input.value = this.queue.shift(); this.submit(); } }),
      edit: (kind, name, text, save) => new Promise(ok => this.openEditor(new SIM.Editor(kind, name, text, save), ok)),
    };
  }
  attach(shell) { this.shell = shell; this.ready(); }
  focus() { if (this.edInput) this.edInput.focus({ preventScroll: true }); else this.input.focus({ preventScroll: true }); }
  show(on) { this.line.style.visibility = on ? '' : 'hidden'; }
  end() { this.box.scrollTop = this.box.scrollHeight; }
  write(t, cls) { const last = this.out.lastChild; if (last && last.className === (cls || '')) last.textContent += t; else this.out.append(mk('span', cls || '', t)); this.end(); }
  ready() {
    this.waiting = null; this.ps.textContent = this.shell.prompt(); this.ps.className = ''; this.input.className = ''; this.input.value = ''; this.show(true); this.strip(); this.end();
    if (this.queue.length) { this.input.value = this.queue.shift(); this.submit(); }
  }
  strip() {
    const st = this.shell.stack, top = this.shell.top(); this.box.style.setProperty('--h', colorOf(top.host)); if (!this.where) return; this.where.textContent = ''; this.where.append('You are here: ');
    const hops = st.filter((s, i) => i === 0 || s.host !== st[i - 1].host); hops.forEach((s, i) => { const last = i === hops.length - 1; if (i) this.where.append(' → '); const b = mk(last ? 'b' : 'span', last ? (top.user === 'root' ? 'root' : '') : 'old', nameOf(s.host)); b.style.setProperty('--h', colorOf(s.host)); this.where.append(b); });
    this.where.append(mk('span', 'mute', ` as ${top.user}${top.user === 'root' ? ' (admin)' : ''}`));
  }
  async submit() {
    const v = this.input.value;
    if (this.waiting) { const w = this.waiting; this.waiting = null; this.write(w.t + (w.hidden ? '' : v) + '\n'); this.input.value = ''; this.show(false); w.ok(v); return; }
    this.write(this.ps.textContent, 'ps'); this.write(v + '\n'); this.input.value = ''; if (v.trim() && v !== this.hist[this.hist.length - 1]) this.hist.push(v); this.hi = this.hist.length; this.show(false);
    let rec = null; try { rec = await this.shell.enter(v); } catch (e) { console.error(e); this.write('This practice terminal could not handle that command. Try a simpler form.\n', 'err'); this.queue = []; }
    if (!this.box.isConnected) return; this.ready(); this.focus(); if (rec && this.onRun) this.onRun(rec);
  }
  key(e) {
    if (e.key === 'Enter') { e.preventDefault(); this.submit(); return; }
    if (e.ctrlKey && e.key === 'c' && !String(getSelection()) && this.input.selectionStart === this.input.selectionEnd) { e.preventDefault(); this.queue = []; if (this.waiting) { const w = this.waiting; this.waiting = null; this.write(w.t + '^C\n'); this.show(false); w.ok(null); } else { this.write(this.ps.textContent, 'ps'); this.write(this.input.value + '^C\n'); this.input.value = ''; } return; }
    if (this.waiting) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); this.hi = Math.max(0, Math.min(this.hist.length, this.hi + (e.key === 'ArrowUp' ? -1 : 1))); this.input.value = this.hist[this.hi] || ''; this.input.setSelectionRange(1e6, 1e6); }
    else if (e.key === 'Tab' && !e.shiftKey && this.input.value) { e.preventDefault(); const r = this.shell.complete(this.input.value); this.input.value = r.text; if (r.options.length) { this.write(this.ps.textContent, 'ps'); this.write(this.input.value + '\n' + r.options.join('  ') + '\n'); } }
    else if (e.ctrlKey && e.key === 'l') { e.preventDefault(); this.out.textContent = ''; }
    else if (e.ctrlKey && e.key === 'd' && !this.input.value) { e.preventDefault(); this.input.value = 'exit'; this.submit(); }
    else if (e.ctrlKey && e.key === 'u') { e.preventDefault(); this.input.value = ''; }
  }
  openEditor(ed, done) {
    const w = mk('div', 'term ed'), help = mk('div', 'help'), txt = mk('div', 'txt'), st = mk('div', 'st'), cap = mk('textarea'); w.style.setProperty('--h', this.box.style.getPropertyValue('--h')); cap.setAttribute('aria-label', `Editing ${ed.name}`); cap.setAttribute('autocapitalize', 'off'); cap.spellcheck = false;
    w.append(help, txt, st, cap); this.box.style.display = 'none'; this.box.after(w); this.edInput = cap; this.editor = ed;
    const draw = () => {
      const typing = ed.mode === 'insert'; help.className = 'help' + (typing ? ' typing' : '');
      help.textContent = ed.kind === 'nano' ? (ed.mode === 'ask' ? 'Save the file? Press y for yes, n for no.' : 'Just type. When you are finished: Ctrl+X, then y to save.') : typing ? 'TYPING mode: type your text. Finished? Press Esc.' : ed.mode === 'cmd' ? 'Now press Enter. (:wq = save and quit, :q! = quit without saving)' : ed.dirty ? 'MOVING mode: to save and quit, type  :wq  and press Enter. To type more, press i.' : 'MOVING mode: use the arrow keys. Press i to start typing. To leave, type  :q  and press Enter.';
      txt.textContent = ''; ed.L.forEach((l, y) => { if (y === ed.y) { const c = mk('span', 'cur' + (typing ? ' bar' : ''), l[ed.x] || ' '); txt.append(l.slice(0, ed.x), c, l.slice(ed.x + 1) + '\n'); } else txt.append(l + '\n'); }); if (ed.kind !== 'nano') txt.append(mk('span', 'til', '~\n~\n~'));
      st.textContent = ed.mode === 'cmd' ? ed.cmd : ed.msg || (typing && ed.kind !== 'nano' ? '-- INSERT --' : ' '); const c = txt.querySelector('.cur'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (ed.done) { w.remove(); this.box.style.display = ''; this.edInput = this.editor = null; this.focus(); done(); }
    };
    cap.addEventListener('keydown', e => {
      if (e.isComposing || e.altKey || e.metaKey || ['Shift', 'Control', 'Alt', 'CapsLock', 'Unidentified', 'Process'].includes(e.key)) return; const ctrl = e.ctrlKey && !e.getModifierState('AltGraph');
      if (ctrl && (e.key === 'v' || e.key === 'V')) return; if (ctrl && !'cxosk['.includes(e.key)) return; e.preventDefault(); ed.key(e.key, ctrl); draw();
    });
    cap.addEventListener('input', () => { for (const ch of cap.value) ed.key(ch === '\n' ? 'Enter' : ch); cap.value = ''; draw(); }); // phones
    cap.addEventListener('paste', e => { e.preventDefault(); const t = e.clipboardData.getData('text'); if (ed.kind !== 'nano' && ed.mode === 'normal') { ed.key('i'); } ed.paste(t); draw(); });
    w.addEventListener('click', () => { if (!String(getSelection())) cap.focus({ preventScroll: true }); }); draw(); cap.focus({ preventScroll: true });
  }
}
window.Terminal = Terminal;
})();
