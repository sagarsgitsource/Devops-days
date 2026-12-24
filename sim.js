/* A small, safe imitation of the KodeKloud servers. Nothing here touches your real computer. */
(function (root) {
'use strict';

const DOMAIN = '.stratos.xfusioncorp.com';
const HOSTS = {
  jumphost: { user: 'thor',   pw: 'mjolnir123', ip: '172.16.238.3',  label: 'Jump host' },
  stapp01:  { user: 'tony',   pw: 'Ir0nM@n',    ip: '172.16.238.10', label: 'App Server 1' },
  stapp02:  { user: 'steve',  pw: 'Am3ric@',    ip: '172.16.238.11', label: 'App Server 2' },
  stapp03:  { user: 'banner', pw: 'BigGr33n',   ip: '172.16.238.12', label: 'App Server 3' },
  ststor01: { user: 'natasha', pw: 'Bl@kW',     ip: '172.16.238.15', label: 'Storage Server' },
  'iac-server': { user: 'bob', pw: 'caleston123', ip: '172.16.238.20', label: 'Terraform machine' },
};
const PACKAGES = {
  cronie: { svc: 'crond' }, httpd: { svc: 'httpd' }, nginx: { svc: 'nginx' }, git: {}, tree: {}, wget: {}, nano: {}, 'vim-enhanced': {},
  'selinux-policy': { se: 1 }, 'selinux-policy-targeted': { se: 1 }, policycoreutils: {}, 'policycoreutils-python-utils': {},
};
const SVC_DESC = { sshd: 'OpenSSH server daemon', crond: 'Command Scheduler', httpd: 'The Apache HTTP Server', nginx: 'The nginx HTTP server' };
const SSHD_CONFIG = `# This is the SSH server configuration file.
Port 22
#ListenAddress 0.0.0.0

# Authentication:
PermitRootLogin yes
#MaxAuthTries 6
PubkeyAuthentication yes
PasswordAuthentication yes
UsePAM yes
Subsystem sftp /usr/libexec/openssh/sftp-server
`;
const SELINUX_CONFIG = `# This file controls the state of SELinux on the system.
# SELINUX= can take one of these three values:
#     enforcing - SELinux security policy is enforced.
#     permissive - SELinux prints warnings instead of enforcing.
#     disabled - No SELinux policy is loaded.
SELINUX=enforcing
# SELINUXTYPE= can take one of these values:
#     targeted - Targeted processes are protected.
SELINUXTYPE=targeted
`;

/* ---------- world ---------- */
function makeHost(name, box) { // box = this is a container, only root lives here
  const main = box ? 'root' : HOSTS[name].user;
  const h = { name, fs: {}, users: {}, groups: {}, packages: new Set(['openssh-server', 'bash', 'sudo', 'vim-enhanced', 'nano']), services: {}, crontabs: {}, nextUid: 1001, selinux: 'Disabled' };
  const D = (p, m, o, g) => { h.fs[p] = { d: true, m: m === undefined ? 0o755 : m, o: o || 'root', g: g || o || 'root' }; };
  ['/', '/etc', '/etc/ssh', '/home', '/usr', '/usr/bin', '/usr/sbin', '/var', '/var/log', '/opt', '/etc/selinux'].forEach(p => D(p));
  D('/tmp', 0o1777); D('/root', 0o550);
  const F = (p, c, m, o) => { h.fs[p] = { c, m: m === undefined ? 0o644 : m, o: o || 'root', g: o || 'root' }; };
  F('/etc/passwd', null); h.fs['/etc/passwd'].gen = 'passwd';
  F('/etc/shadow', null, 0); h.fs['/etc/shadow'].gen = 'shadow';
  F('/etc/group', null); h.fs['/etc/group'].gen = 'group';
  F('/etc/hostname', name + DOMAIN + '\n');
  F('/etc/hosts', '127.0.0.1 localhost\n' + Object.entries(HOSTS).map(([n, x]) => `${x.ip} ${n}${DOMAIN} ${n}`).join('\n') + '\n');
  F('/etc/os-release', 'NAME="CentOS Stream"\nVERSION="9"\nID="centos"\nPRETTY_NAME="CentOS Stream 9"\n');
  F('/etc/ssh/sshd_config', SSHD_CONFIG, 0o600);
  h.users.root = { uid: 0, gid: 0, home: '/root', shell: '/bin/bash', pw: null, comment: 'root', exp: null };
  h.groups.root = { gid: 0, m: [] };
  h.users.bin = { uid: 1, gid: 1, home: '/bin', shell: '/sbin/nologin', pw: null, comment: 'bin', exp: null };
  h.groups.bin = { gid: 1, m: [] };
  h.users.sshd = { uid: 74, gid: 74, home: '/usr/share/empty.sshd', shell: '/sbin/nologin', pw: null, comment: 'Privilege-separated SSH', exp: null };
  h.groups.sshd = { gid: 74, m: [] };
  h.groups.wheel = { gid: 10, m: box ? [] : [main] };
  if (box) { h.box = true; h.packages = new Set(); h.sshd = {}; return h; }
  const u = main;
  h.users[u] = { uid: 1000, gid: 1000, home: '/home/' + u, shell: '/bin/bash', pw: HOSTS[name].pw, comment: '', exp: null };
  h.groups[u] = { gid: 1000, m: [] };
  D('/home/' + u, 0o700, u);
  h.services.sshd = { active: true, enabled: true };
  h.sshd = parseSshd(SSHD_CONFIG);
  return h;
}
function parseSshd(text) {
  const m = /^\s*PermitRootLogin\s+(\S+)/mi.exec(text);
  return { root: m ? m[1].toLowerCase() : 'prohibit-password' };
}
function makeWorld() {
  const w = { hosts: {}, log: [], keys: {}, tf: {}, k8s: null };
  Object.keys(HOSTS).forEach(n => { w.hosts[n] = makeHost(n); });
  return w;
}

/* ---------- files ---------- */
const dirname = p => p === '/' ? '/' : (p.slice(0, p.lastIndexOf('/')) || '/');
const basename = p => p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1);
function resolve(cwd, p) {
  const parts = (p.startsWith('/') ? p : cwd + '/' + p).split('/'), out = [];
  for (const x of parts) { if (!x || x === '.') continue; if (x === '..') out.pop(); else out.push(x); }
  return '/' + out.join('/');
}
const primaryGroup = (h, u) => Object.keys(h.groups).find(g => h.users[u] && h.groups[g].gid === h.users[u].gid) || u;
function groupsOf(h, u) {
  const p = primaryGroup(h, u);
  return [p, ...Object.keys(h.groups).filter(g => g !== p && h.groups[g].m.includes(u))];
}
function mayNode(h, u, n, bit) {
  if (u === 'root') return bit !== 1 || n.d || (n.m & 0o111) !== 0;
  if (n.o === u) return !!((n.m >> 6) & bit);
  if (groupsOf(h, u).includes(n.g)) return !!((n.m >> 3) & bit);
  return !!(n.m & bit);
}
class ShErr extends Error {}
const fail = m => { throw new ShErr(m); };
function reach(h, u, p) { // every parent folder must be enterable
  let q = p; const chain = [];
  while (q !== '/') { q = dirname(q); chain.unshift(q); }
  for (const c of chain) {
    if (!h.fs[c]) fail('No such file or directory');
    if (!h.fs[c].d) fail('Not a directory');
    if (!mayNode(h, u, h.fs[c], 1)) fail('Permission denied');
  }
}
function genFile(h, kind) {
  const us = Object.entries(h.users);
  if (kind === 'passwd') return us.map(([n, x]) => `${n}:x:${x.uid}:${x.gid}:${x.comment}:${x.home}:${x.shell}`).join('\n') + '\n';
  if (kind === 'group') return Object.entries(h.groups).map(([n, g]) => `${n}:x:${g.gid}:${g.m.join(',')}`).join('\n') + '\n';
  return us.map(([n, x]) => `${n}:${x.pw ? '$6$rounds$' + 'kq8ZsV1xF' : x.uid && x.uid < 1000 ? '*' : '!!'}:20000:0:99999:7::${x.exp ? Math.floor(Date.parse(x.exp) / 864e5) : ''}:`).join('\n') + '\n';
}
const content = (h, n) => n.gen ? genFile(h, n.gen) : n.c;
function readFile(h, u, p) {
  reach(h, u, p); const n = h.fs[p];
  if (!n) fail('No such file or directory');
  if (n.d) fail('Is a directory');
  if (!mayNode(h, u, n, 4)) fail('Permission denied');
  return content(h, n);
}
function writeFile(h, u, p, c, append) {
  reach(h, u, p); const n = h.fs[p];
  if (n) {
    if (n.d) fail('Is a directory');
    if (!mayNode(h, u, n, 2)) fail('Permission denied');
    if (n.gen) fail('This practice terminal does not allow hand-editing this file. Use useradd / usermod / chage instead');
    n.c = append ? n.c + c : c; n.t = Date.now();
  } else {
    if (!mayNode(h, u, h.fs[dirname(p)], 2)) fail('Permission denied');
    h.fs[p] = { c, m: 0o644, o: u, g: primaryGroup(h, u), t: Date.now() };
  }
}
const children = (h, p) => Object.keys(h.fs).filter(k => k !== '/' && dirname(k) === p).map(basename).sort();
const modeStr = n => (n.d ? 'd' : '-') + [6, 3, 0].map(s => { const b = (n.m >> s) & 7; return (b & 4 ? 'r' : '-') + (b & 2 ? 'w' : '-') + (b & 1 ? 'x' : '-'); }).join('').replace(/(.)$/, c => n.m & 0o1000 ? 't' : c);

/* ---------- shell parsing ---------- */
function tokenize(line, env) {
  const out = []; let i = 0, cur = null, q = false;
  const push = () => { if (cur !== null) out.push({ w: cur, q }); cur = null; q = false; };
  const varAt = () => { // line[i] === '$'
    if (line[i + 1] === '(') fail('bash: this practice terminal does not support $( ) yet');
    const m = /^\$(?:\{(\w+)\}|(\w+|\?))/.exec(line.slice(i));
    if (!m) { i++; return '$'; }
    i += m[0].length; const k = m[1] || m[2]; return env[k] === undefined ? '' : String(env[k]);
  };
  while (i < line.length) {
    const c = line[i];
    if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) fail("bash: unexpected EOF while looking for matching `''"); cur = (cur || '') + line.slice(i + 1, j); q = true; i = j + 1; }
    else if (c === '"') {
      cur = cur || ''; q = true; i++;
      while (i < line.length && line[i] !== '"') {
        if (line[i] === '\\' && '"\\$`'.includes(line[i + 1])) { cur += line[i + 1]; i += 2; }
        else if (line[i] === '$') cur += varAt();
        else cur += line[i++];
      }
      if (i >= line.length) fail("bash: unexpected EOF while looking for matching `\"'"); i++;
    }
    else if (c === '\\') { cur = (cur || '') + (line[i + 1] || ''); q = true; i += 2; }
    else if (c === '$') cur = (cur || '') + varAt();
    else if (c === '`') fail('bash: this practice terminal does not support backticks yet');
    else if (/\s/.test(c)) { push(); i++; }
    else if (c === '#' && cur === null) break;
    else if (/[|&;<>]/.test(c)) {
      const m = /^(\d?>&\d|&>>?|>>|\|\||&&|[|;<>&])/.exec(line.slice(i));
      if ((m[0][0] === '>') && cur !== null && /^[12]$/.test(cur) && !q) { const fd = cur; cur = null; out.push({ op: fd + m[0] }); }
      else { push(); out.push({ op: m[0] }); }
      i += m[0].length;
    }
    else { cur = (cur || '') + c; i++; }
  }
  push(); return out;
}
function editDistance(a, b) {
  const d = [...Array(a.length + 1)].map((_, i) => [i]); for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function toRegex(src, ere, flags) { // grep/sed style pattern -> JS
  if (!ere) src = src.replace(/\\([(){}|+?])|([(){}|+?])/g, (m, esc, lit) => esc ? esc : '\\' + lit);
  src = src.replace(/\[\[:space:\]\]/g, '\\s').replace(/\[\[:digit:\]\]/g, '\\d');
  if (src.startsWith('*')) src = '\\' + src;
  try { return new RegExp(src, flags || ''); } catch (e) { fail('Invalid regular expression'); }
}
function opts(args, withVal, longVal) { // -abc, -s val, --long=val
  const o = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { rest.push(...args.slice(i + 1)); break; }
    if (a.startsWith('--')) { const [k, ...v] = a.slice(2).split('='); if (v.length) o[k] = v.join('='); else if ((longVal || []).includes(k)) o[k] = args[++i]; else o[k] = true; }
    else if (a.length > 1 && a[0] === '-') {
      for (let j = 1; j < a.length; j++) { const f = a[j]; if ((withVal || '').includes(f)) { o[f] = a.slice(j + 1) || args[++i]; break; } o[f] = true; }
    } else rest.push(a);
  }
  return { o, rest };
}
const lines = s => { const a = s.split('\n'); if (a[a.length - 1] === '') a.pop(); return a; };
const joinl = a => a.length ? a.join('\n') + '\n' : '';
const DAY = 864e5, today = () => new Date(Date.now()).toISOString().slice(0, 10);
const validDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const longDate = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' });
const rnd = n => { let s = ''; const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; while (s.length < n) s += c[Math.floor(Math.random() * c.length)]; return s; };

/* ---------- commands ---------- */
const C = {};   // name -> async (ctx, args) => exit code
const need = (x, what) => x.user !== 'root' ? (x.err(what), true) : false;
const eachFile = async (x, name, files, fn) => {
  if (!files.length) { fn(x.stdin || '', null); return 0; }
  let rc = 0;
  for (const f of files) { try { fn(readFile(x.h, x.user, x.path(f)), f); } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`${name}: ${f}: ${e.message}`); rc = 1; } }
  return rc;
};
C.whoami = async x => { x.out(x.user + '\n'); return 0; };
C.hostname = async x => { x.out(x.h.name + DOMAIN + '\n'); return 0; };
C.pwd = async x => { x.out(x.s.cwd + '\n'); return 0; };
C.true = async () => 0; C.false = async () => 1;
C.uname = async (x, a) => { x.out(a.length ? `Linux ${x.h.name} 5.14.0 x86_64 GNU/Linux\n` : 'Linux\n'); return 0; };
C.date = async x => { x.out(new Date().toString().replace(/ GMT.*/, '') + '\n'); return 0; };
C.clear = async x => { x.ui.clear(); return 0; };
C.uptime = async x => { x.out(' 10:24:01 up 3 days,  2:11,  1 user,  load average: 0.02, 0.04, 0.00\n'); return 0; };
C.free = async x => { x.out('               total        used        free\nMem:         4028416      912340     2456112\nSwap:              0           0           0\n'); return 0; };
C.df = async x => { x.out('Filesystem      Size  Used Avail Use% Mounted on\noverlay          40G   11G   29G  28% /\n'); return 0; };
C.history = async x => { x.out(joinl(x.world.log.map((l, i) => String(i + 1).padStart(5) + '  ' + l.line))); return 0; };
C.export = async (x, a) => { a.forEach(v => { const [k, ...r] = v.split('='); if (r.length) x.s.env[k] = r.join('='); }); return 0; };
C.echo = async (x, a) => { let n = false, e = false; while (/^-[ne]+$/.test(a[0] || '')) { if (a[0].includes('n')) n = true; if (a[0].includes('e')) e = true; a = a.slice(1); } let t = a.join(' '); if (e) t = t.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); x.out(t + (n ? '' : '\n')); return 0; };
C.id = async (x, a) => {
  const u = a.find(v => v[0] !== '-') || x.user, r = x.h.users[u];
  if (!r) { x.err(`id: '${u}': no such user`); return 1; }
  const g = groupsOf(x.h, u).map(n => `${x.h.groups[n].gid}(${n})`);
  x.out(`uid=${r.uid}(${u}) gid=${g[0]} groups=${g.join(',')}\n`); return 0;
};
C.groups = async (x, a) => { x.out(groupsOf(x.h, a[0] || x.user).join(' ') + '\n'); return 0; };
C.cd = async (x, a) => {
  let t = a[0] || x.h.users[x.user].home; if (t === '-') t = x.s.old || x.s.cwd;
  const p = x.path(t);
  try { reach(x.h, x.user, p); const n = x.h.fs[p]; if (!n) fail('No such file or directory'); if (!n.d) fail('Not a directory'); if (!mayNode(x.h, x.user, n, 1)) fail('Permission denied'); }
  catch (e) { x.err(`bash: cd: ${a[0]}: ${e.message}`); return 1; }
  x.real.old = x.real.cwd; x.real.cwd = p; return 0;
};
C.ls = async (x, a) => {
  const { o, rest } = opts(a); let rc = 0; const files = rest.length ? rest : ['.'];
  const row = (n, name) => { if (!o.l) return name; const size = n.d ? 4096 : content(x.h, n).length, t = new Date(n.t || Date.now() - 3 * DAY).toString(); return `${modeStr(n)} ${n.d ? 2 : 1} ${n.o.padEnd(6)} ${n.g.padEnd(6)} ${String(size).padStart(5)} ${t.slice(4, 10)} ${t.slice(16, 21)} ${name}`; };
  const show = r => x.out(o.l || o['1'] ? joinl(r) : r.length ? r.join('  ') + '\n' : '');
  for (const f of files) {
    try {
      const p = x.path(f); reach(x.h, x.user, p); const n = x.h.fs[p]; if (!n) fail('No such file or directory');
      if (!n.d || o.d) { show([row(n, f)]); continue; }
      if (!mayNode(x.h, x.user, n, 4)) fail('Permission denied');
      if (files.length > 1) x.out(f + ':\n');
      const kids = children(x.h, p).filter(k => o.a || o.A || k[0] !== '.');
      const r = kids.map(k => row(x.h.fs[(p === '/' ? '' : p) + '/' + k], k));
      if (o.a) r.unshift(row(n, '.'), row(x.h.fs[dirname(p)], '..'));
      if (o.l) x.out(`total ${kids.length * 4}\n`);
      show(r);
    } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`ls: cannot ${e.message === 'Permission denied' ? 'open' : 'access'} '${f}': ${e.message}`); rc = 2; }
  }
  return rc;
};
C.ll = (x, a) => C.ls(x, ['-l', ...a]);
C.cat = async (x, a) => eachFile(x, 'cat', a.filter(v => v[0] !== '-'), t => { x.out(a.includes('-n') ? joinl(lines(t).map((l, i) => String(i + 1).padStart(6) + '  ' + l)) : t); });
C.less = C.cat; C.more = C.cat;
const headTail = (name, cut) => async (x, a) => {
  a = a.map(v => /^-\d+$/.test(v) ? '-n' + v.slice(1) : v);
  const { o, rest } = opts(a, 'n'); return eachFile(x, name, rest, t => x.out(joinl(cut(lines(t), Math.abs(+o.n || 10)))));
};
C.head = headTail('head', (l, n) => l.slice(0, n)); C.tail = headTail('tail', (l, n) => l.slice(-n));
C.wc = async (x, a) => { const { o, rest } = opts(a); return eachFile(x, 'wc', rest, (t, f) => x.out((o.l ? lines(t).length : `${lines(t).length} ${t.split(/\s+/).filter(Boolean).length} ${t.length}`) + (f ? ' ' + f : '') + '\n')); };
C.sort = async (x, a) => { const { o, rest } = opts(a); return eachFile(x, 'sort', rest, t => { let l = lines(t).sort(); if (o.n) l.sort((p, q) => parseFloat(p) - parseFloat(q)); if (o.r) l.reverse(); if (o.u) l = [...new Set(l)]; x.out(joinl(l)); }); };
C.uniq = async (x, a) => eachFile(x, 'uniq', a, t => x.out(joinl(lines(t).filter((l, i, r) => l !== r[i - 1]))));
C.cut = async (x, a) => { const { o, rest } = opts(a, 'df'); return eachFile(x, 'cut', rest, t => x.out(joinl(lines(t).map(l => { const p = l.split(o.d || '\t'); return String(o.f || 1).split(',').map(k => p[k - 1]).filter(v => v !== undefined).join(o.d || '\t'); })))); };
C.grep = async (x, a) => {
  const { o, rest } = opts(a, 'eABC'); const pat = o.e || rest.shift();
  if (pat === undefined) { x.err('Usage: grep [OPTION]... PATTERNS [FILE]...'); return 2; }
  const re = toRegex(pat, o.E, o.i ? 'i' : ''); let hit = false;
  if (o.r) { const base = rest.length ? rest : ['.']; rest.length = 0; base.forEach(b => { const p = x.path(b); Object.keys(x.h.fs).filter(k => !x.h.fs[k].d && (k === p || k.startsWith(p === '/' ? '/' : p + '/'))).forEach(k => rest.push(k)); }); }
  const rc = await eachFile(x, 'grep', rest, (t, f) => {
    const r = []; lines(t).forEach((l, i) => { if (re.test(l) !== !!o.v) r.push((rest.length > 1 && !o.h ? f + ':' : '') + (o.n ? i + 1 + ':' : '') + l); });
    if (r.length) hit = true; if (!o.q) x.out(o.c ? r.length + '\n' : joinl(r));
  });
  return rc ? 2 : hit ? 0 : 1;
};
C.egrep = (x, a) => C.grep(x, ['-E', ...a]);
function sedCompile(src, ere) {
  let s = src.trim(), addr = null, m;
  if ((m = /^\/((?:\\.|[^\/])*)\/\s*/.exec(s))) { const re = toRegex(m[1].replace(/\\\//g, '/'), ere); addr = l => re.test(l); s = s.slice(m[0].length); }
  else if ((m = /^(\d+|\$)\s*/.exec(s))) { const n = m[1]; addr = (l, i, tot) => n === '$' ? i === tot - 1 : i === n - 1; s = s.slice(m[0].length); }
  if (s[0] === 's' && s.length > 1) {
    const d = s[1], p = ['']; let i = 2;
    for (; i < s.length && p.length < 3; i++) { if (s[i] === '\\' && s[i + 1] === d) { p[p.length - 1] += d; i++; } else if (s[i] === '\\') { p[p.length - 1] += s[i] + (s[i + 1] || ''); i++; } else if (s[i] === d) p.push(''); else p[p.length - 1] += s[i]; }
    if (p.length < 3) fail("sed: -e expression #1: unterminated `s' command");
    const fl = s.slice(i), re = toRegex(p[0], ere, (fl.includes('g') ? 'g' : '') + (/i/i.test(fl) ? 'i' : ''));
    const rep = (...g) => p[1].replace(/\\(\d)|\\(.)|&/g, (t, n, c) => n ? g[n] || '' : c ? (c === 'n' ? '\n' : c) : g[0]);
    return { addr, run: l => ({ l: l.replace(re, rep), p: fl.includes('p') && l.search(re) >= 0 }) };
  }
  if (s === 'd') return { addr, run: () => ({ del: true }) };
  if (s === 'p') return { addr, run: l => ({ l, p: true }) };
  if ((m = /^([aic])\\?\s*(.*)$/.exec(s))) return { addr, run: l => m[1] === 'c' ? { l: m[2] } : m[1] === 'a' ? { l: l + '\n' + m[2] } : { l: m[2] + '\n' + l } };
  fail(`sed: -e expression #1: unknown command: \`${s[0] || ''}'`);
}
C.sed = async (x, a) => {
  let inplace = false, suffix = '', quiet = false, ere = false; const ex = [], rest = [];
  for (let i = 0; i < a.length; i++) {
    if (/^(-i|--in-place)/.test(a[i])) { inplace = true; suffix = a[i].replace(/^(-i|--in-place=?)/, ''); }
    else if (a[i] === '-n') quiet = true; else if (a[i] === '-E' || a[i] === '-r') ere = true;
    else if (a[i] === '-e') ex.push(a[++i]); else rest.push(a[i]);
  }
  if (!ex.length) ex.push(rest.shift()); if (ex[0] === undefined) { x.err('Usage: sed [OPTION]... {script} [input-file]...'); return 1; }
  const prog = ex.join(';').split(/;(?=\s*(?:\/|s\W|\d|\$))/).map(e => sedCompile(e, ere));
  const run = t => { const r = [], L = lines(t); L.forEach((l, i) => { let dead = false; const extra = []; for (const c of prog) { if (c.addr && !c.addr(l, i, L.length)) continue; const z = c.run(l); if (z.del) { dead = true; break; } l = z.l; if (z.p) extra.push(l); } if (!dead) { r.push(...extra); if (!quiet) r.push(l); } }); return joinl(r); };
  if (inplace) { let rc = 0; for (const f of rest) { const p = x.path(f); try { const t = readFile(x.h, x.user, p); if (!mayNode(x.h, x.user, x.h.fs[dirname(p)], 2)) fail(`couldn't open temporary file: Permission denied`); if (suffix) writeFile(x.h, x.user, p + suffix, t); const n = x.h.fs[p]; if (n.gen) fail('use useradd / usermod for this file'); n.c = run(t); n.t = Date.now(); } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`sed: can't read ${f}: ${e.message}`); rc = 2; } } return rc; }
  return eachFile(x, 'sed', rest, t => x.out(run(t)));
};
C.tee = async (x, a) => { const { o, rest } = opts(a); let rc = 0; x.out(x.stdin || ''); for (const f of rest) { try { writeFile(x.h, x.user, x.path(f), x.stdin || '', o.a); } catch (e) { x.err(`tee: ${f}: ${e.message}`); rc = 1; } } return rc; };
C.touch = async (x, a) => { let rc = 0; for (const f of a.filter(v => v[0] !== '-')) { try { const p = x.path(f); if (x.h.fs[p]) x.h.fs[p].t = Date.now(); else writeFile(x.h, x.user, p, ''); } catch (e) { x.err(`touch: cannot touch '${f}': ${e.message}`); rc = 1; } } return rc; };
C.mkdir = async (x, a) => {
  const { o, rest } = opts(a, 'm'); let rc = 0; if (!rest.length) { x.err('mkdir: missing operand'); return 1; }
  const mk = p => { reach(x.h, x.user, p); if (!mayNode(x.h, x.user, x.h.fs[dirname(p)], 2)) fail('Permission denied'); x.h.fs[p] = { d: true, m: o.m ? parseInt(o.m, 8) : 0o755, o: x.user, g: primaryGroup(x.h, x.user), t: Date.now() }; };
  for (const f of rest) { try { const p = x.path(f); if (o.p) { let q = ''; for (const part of p.split('/').slice(1)) { q += '/' + part; if (!x.h.fs[q]) mk(q); } } else { if (x.h.fs[p]) fail('File exists'); mk(p); } } catch (e) { x.err(`mkdir: cannot create directory '${f}': ${e.message}`); rc = 1; } }
  return rc;
};
C.rm = async (x, a) => {
  const { o, rest } = opts(a); let rc = 0; if (!rest.length) { x.err('rm: missing operand'); return 1; }
  for (const f of rest) { try { const p = x.path(f); if (p === '/') { x.err("rm: it is dangerous to operate recursively on '/'"); return 1; } reach(x.h, x.user, p); const n = x.h.fs[p]; if (!n) { if (o.f) continue; fail('No such file or directory'); } if (n.d && !(o.r || o.R)) fail('Is a directory'); if (!mayNode(x.h, x.user, x.h.fs[dirname(p)], 2)) fail('Permission denied'); if ((x.h.fs[dirname(p)].m & 0o1000) && x.user !== 'root' && n.o !== x.user) fail('Operation not permitted'); Object.keys(x.h.fs).forEach(k => { if (k === p || k.startsWith(p + '/')) delete x.h.fs[k]; }); } catch (e) { x.err(`rm: cannot remove '${f}': ${e.message}`); rc = 1; } }
  return rc;
};
C.rmdir = async (x, a) => { for (const f of a) { if (children(x.h, x.path(f)).length) { x.err(`rmdir: failed to remove '${f}': Directory not empty`); return 1; } } return C.rm(x, ['-r', ...a]); };
C.cp = async (x, a) => {
  const { o, rest } = opts(a); if (rest.length < 2) { x.err('cp: missing destination file operand'); return 1; }
  const dst = x.path(rest.pop()); let rc = 0;
  for (const f of rest) { try { const p = x.path(f), n = x.h.fs[p]; if (n && n.d) { if (!(o.r || o.R || o.a)) { x.err(`cp: -r not specified; omitting directory '${f}'`); rc = 1; continue; } const to = x.h.fs[dst] ? dst + '/' + basename(p) : dst; reach(x.h, x.user, to); if (!mayNode(x.h, x.user, x.h.fs[dirname(to)], 2)) fail('Permission denied'); Object.keys(x.h.fs).filter(k => k === p || k.startsWith(p + '/')).forEach(k => { x.h.fs[to + k.slice(p.length)] = Object.assign({}, x.h.fs[k], { o: x.user, g: primaryGroup(x.h, x.user) }); }); continue; }
    const t = readFile(x.h, x.user, p), to = x.h.fs[dst] && x.h.fs[dst].d ? resolve(dst, basename(p)) : dst, fresh = !x.h.fs[to]; writeFile(x.h, x.user, to, t); if (fresh) x.h.fs[to].m = n.m; } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`cp: cannot copy '${f}': ${e.message}`); rc = 1; } }
  return rc;
};
C.mv = async (x, a) => {
  const { rest } = opts(a); if (rest.length < 2) { x.err('mv: missing destination file operand'); return 1; }
  const dst = x.path(rest.pop());
  for (const f of rest) { try { const p = x.path(f); reach(x.h, x.user, p); if (!x.h.fs[p]) fail('No such file or directory'); const to = x.h.fs[dst] && x.h.fs[dst].d ? resolve(dst, basename(p)) : dst; reach(x.h, x.user, to); if (![p, to].every(q => mayNode(x.h, x.user, x.h.fs[dirname(q)], 2))) fail('Permission denied'); if (to !== p) Object.keys(x.h.fs).filter(k => k === p || k.startsWith(p + '/')).forEach(k => { x.h.fs[to + k.slice(p.length)] = x.h.fs[k]; delete x.h.fs[k]; }); } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`mv: cannot move '${f}': ${e.message}`); return 1; } }
  return 0;
};
C.stat = async (x, a) => { for (const f of a.filter(v => v[0] !== '-')) { const n = x.h.fs[x.path(f)]; if (!n) { x.err(`stat: cannot statx '${f}': No such file or directory`); return 1; } x.out(`  File: ${f}\nAccess: (${(n.m & 0o7777).toString(8).padStart(4, '0')}/${modeStr(n)})  Uid: (${n.o})  Gid: (${n.g})\n`); } return 0; };
C.find = async (x, a) => { const base = a[0] && a[0][0] !== '-' ? a[0] : '.', { o } = { o: {} }; for (let i = 0; i < a.length; i++) { if (a[i] === '-name') o.name = a[i + 1]; if (a[i] === '-type') o.type = a[i + 1]; } const p = x.path(base), re = o.name && glob(o.name); const r = Object.keys(x.h.fs).sort().filter(k => (k === p || k.startsWith(p === '/' ? '/' : p + '/')) && (!re || re.test(basename(k))) && (!o.type || (o.type === 'd') === !!x.h.fs[k].d)); x.out(joinl(r.map(k => base + (k === p ? '' : (base.endsWith('/') ? '' : '/') + k.slice(p === '/' ? 1 : p.length + 1))))); return 0; };
const glob = g => new RegExp('^' + g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
C.chmod = async (x, a) => {
  const rec = a.includes('-R'); const [m, ...files] = a.filter(v => !['-R', '-v', '-f'].includes(v));
  if (!files.length) { x.err(`chmod: missing operand${m ? ` after '${m}'` : ''}`); return 1; }
  const apply = n => {
    if (/^[0-7]{3,4}$/.test(m)) { n.m = parseInt(m, 8); return; }
    for (const part of m.split(',')) { const z = /^([ugoa]*)([-+=])([rwxX]*)$/.exec(part); if (!z) fail(`chmod: invalid mode: '${m}'`); const who = z[1] && !z[1].includes('a') ? z[1] : 'ugo'; let b = 0; for (const c of z[3]) b |= { r: 4, w: 2, x: 1, X: n.d ? 1 : 0 }[c]; for (const w of who) { const s = { u: 6, g: 3, o: 0 }[w]; if (z[2] === '+') n.m |= b << s; else if (z[2] === '-') n.m &= ~(b << s); else n.m = (n.m & ~(7 << s)) | (b << s); } }
  };
  let rc = 0;
  for (const f of files) { const p = x.path(f), n = x.h.fs[p]; if (!n) { x.err(`chmod: cannot access '${f}': No such file or directory`); rc = 1; continue; } if (x.user !== 'root' && n.o !== x.user) { x.err(`chmod: changing permissions of '${f}': Operation not permitted`); rc = 1; continue; } (rec ? Object.keys(x.h.fs).filter(k => k === p || k.startsWith(p + '/')) : [p]).forEach(k => apply(x.h.fs[k])); }
  return rc;
};
C.chown = async (x, a) => { const { o, rest } = opts(a), [who, ...files] = rest; if (need(x, `chown: changing ownership of '${files[0]}': Operation not permitted`)) return 1; const [u, g] = (who || '').split(':'); if (u && !x.h.users[u]) { x.err(`chown: invalid user: '${who}'`); return 1; } for (const f of files) { const p = x.path(f); if (!x.h.fs[p]) { x.err(`chown: cannot access '${f}': No such file or directory`); return 1; } Object.keys(x.h.fs).filter(k => k === p || (o.R && k.startsWith(p + '/'))).forEach(k => { if (u) x.h.fs[k].o = u; if (g) x.h.fs[k].g = g; }); } return 0; };

/* users */
C.useradd = async (x, a) => {
  const { o, rest } = opts(a, 'secdugG', ['shell', 'expiredate', 'comment', 'home-dir', 'home', 'uid', 'gid', 'groups']); const n = rest[0], h = x.h;
  if (!n) { x.err('Usage: useradd [options] LOGIN'); return 2; }
  if (need(x, 'useradd: Permission denied.\nuseradd: cannot lock /etc/passwd; try again later.')) return 1;
  if (h.users[n]) { x.err(`useradd: user '${n}' already exists`); return 9; }
  if (!/^[a-z_][a-z0-9_-]*$/i.test(n)) { x.err(`useradd: invalid user name '${n}'`); return 3; }
  const exp = o.e || o.expiredate; if (exp && !validDate(exp)) { x.err(`useradd: invalid date '${exp}'`); return 3; }
  const shell = o.s || o.shell || '/bin/bash';
  if (!/^\/(usr\/)?(s?bin)\/(bash|sh|nologin|false|true)$/.test(shell)) x.err(`useradd: Warning: missing or non-executable shell '${shell}'`);
  const extra = String(o.G || o.groups || '').split(',').filter(Boolean); const bad = extra.find(g => !h.groups[g]); if (bad) { x.err(`useradd: group '${bad}' does not exist`); return 6; }
  const uid = +(o.u || o.uid) || h.nextUid++; const home = o.d || o['home-dir'] || o.home || '/home/' + n;
  h.users[n] = { uid, gid: uid, home, shell, pw: null, comment: o.c || o.comment || '', exp: exp || null };
  h.groups[n] = { gid: uid, m: [] }; extra.forEach(g => h.groups[g].m.push(n));
  if (!o.M && !o['no-create-home'] && !(o.r && !o.m)) h.fs[home] = { d: true, m: 0o700, o: n, g: n, t: Date.now() };
  return 0;
};
C.adduser = C.useradd;
C.usermod = async (x, a) => {
  const { o, rest } = opts(a, 'secdG', ['shell', 'expiredate', 'comment', 'groups', 'home']); const u = x.h.users[rest[0]];
  if (need(x, 'usermod: Permission denied.\nusermod: cannot lock /etc/passwd; try again later.')) return 1;
  if (!u) { x.err(`usermod: user '${rest[0]}' does not exist`); return 6; }
  const e = o.e !== undefined ? o.e : o.expiredate; if (e !== undefined) { if (e && !validDate(e)) { x.err(`usermod: invalid date '${e}'`); return 3; } u.exp = e || null; }
  if (o.s || o.shell) u.shell = o.s || o.shell; if (o.c) u.comment = o.c;
  if (o.G) { if (!o.a) Object.values(x.h.groups).forEach(g => { g.m = g.m.filter(v => v !== rest[0]); }); for (const g of o.G.split(',')) { if (!x.h.groups[g]) { x.err(`usermod: group '${g}' does not exist`); return 6; } if (!x.h.groups[g].m.includes(rest[0])) x.h.groups[g].m.push(rest[0]); } }
  return 0;
};
C.userdel = async (x, a) => { const { o, rest } = opts(a), n = rest[0]; if (need(x, 'userdel: Permission denied.')) return 1; if (!x.h.users[n]) { x.err(`userdel: user '${n}' does not exist`); return 6; } const home = x.h.users[n].home; delete x.h.users[n]; delete x.h.groups[n]; if (o.r) Object.keys(x.h.fs).forEach(k => { if (k === home || k.startsWith(home + '/')) delete x.h.fs[k]; }); return 0; };
C.groupadd = async (x, a) => { const n = opts(a, 'g').rest[0]; if (need(x, 'groupadd: Permission denied.')) return 1; if (x.h.groups[n]) { x.err(`groupadd: group '${n}' already exists`); return 9; } x.h.groups[n] = { gid: x.h.nextUid++, m: [] }; return 0; };
C.passwd = async (x, a) => {
  const n = a.find(v => v[0] !== '-') || x.user, u = x.h.users[n]; if (n !== x.user && need(x, 'passwd: Only root can specify a user name.')) return 1; if (!u) { x.err(`passwd: Unknown user name '${n}'.`); return 1; }
  x.say(`Changing password for user ${n}.`); const p1 = await x.ask('New password: ', true), p2 = await x.ask('Retype new password: ', true); if (!p1 || p1 !== p2) { x.err('Sorry, passwords do not match.\npasswd: Authentication token manipulation error'); return 1; } u.pw = p1; x.out('passwd: all authentication tokens updated successfully.\n'); return 0;
};
C.chage = async (x, a) => {
  const { o, rest } = opts(a, 'EMmWI', ['expiredate']), u = x.h.users[rest[0]]; if (x.user !== 'root' && !(o.l && rest[0] === x.user)) { x.err('chage: Permission denied.'); return 1; } if (!u) { x.err(`chage: user '${rest[0]}' does not exist in /etc/passwd`); return 1; }
  const e = o.E || o.expiredate; if (e) { if (e === '-1') u.exp = null; else if (!validDate(e)) { x.err(`chage: invalid date '${e}'`); return 1; } else u.exp = e; }
  if (o.l) x.out(`Last password change\t\t\t\t\t: ${longDate(today())}\nPassword expires\t\t\t\t\t: never\nPassword inactive\t\t\t\t\t: never\nAccount expires\t\t\t\t\t\t: ${u.exp ? longDate(u.exp) : 'never'}\nMinimum number of days between password change\t\t: 0\nMaximum number of days between password change\t\t: 99999\n`); return 0;
};
C.getent = async (x, a) => { const t = genFile(x.h, a[0] === 'group' ? 'group' : 'passwd'), r = lines(t).filter(l => !a[1] || l.startsWith(a[1] + ':')); x.out(joinl(r)); return r.length ? 0 : 2; };

/* packages and services */
const pm = tool => async (x, a) => {
  const yes = a.some(v => v === '-y' || v === '--assumeyes'), [act, ...pk] = a.filter(v => v[0] !== '-'), h = x.h;
  if (act === 'list') { x.out('Installed Packages\n' + joinl([...h.packages].sort().filter(p => !pk[0] || pk[0] === 'installed' || p === pk[0]).map(p => p + '.x86_64   @baseos'))); return 0; }
  if (!['install', 'remove', 'erase', 'update', 'reinstall'].includes(act)) { x.err(`usage: ${tool} install <package>`); return 1; }
  if (need(x, 'Error: This command has to be run with superuser privileges (under the root user on most systems).')) return 1;
  if (act === 'update') { x.out('Dependencies resolved.\nNothing to do.\nComplete!\n'); return 0; }
  if (act === 'install') {
    const bad = pk.filter(p => !PACKAGES[p] && !h.packages.has(p)); if (bad.length) { x.err(bad.map(p => `No match for argument: ${p}`).join('\n') + `\nError: Unable to find a match: ${bad.join(' ')}`); return 1; }
    const todo = pk.filter(p => !h.packages.has(p)); pk.filter(p => h.packages.has(p)).forEach(p => x.out(`Package ${p} is already installed.\n`)); if (!todo.length) { x.out('Dependencies resolved.\nNothing to do.\nComplete!\n'); return 0; }
    x.say('Dependencies resolved.\nInstalling:\n' + todo.map(p => ` ${p}   x86_64   baseos`).join('\n')); if (!yes && !/^y/i.test(await x.ask('Is this ok [y/N]: ') || '')) { x.err('Operation aborted.'); return 1; }
    todo.forEach(p => { h.packages.add(p); const i = PACKAGES[p]; if (i.svc) h.services[i.svc] = { active: false, enabled: false }; if (i.se && !h.fs['/etc/selinux/config']) h.fs['/etc/selinux/config'] = { c: SELINUX_CONFIG, m: 0o644, o: 'root', g: 'root', t: Date.now() }; });
    x.out('\nInstalled:\n' + todo.map(p => '  ' + p + '.x86_64').join('\n') + '\n\nComplete!\n'); return 0;
  }
  pk.forEach(p => { h.packages.delete(p); const i = PACKAGES[p]; if (i && i.svc) delete h.services[i.svc]; }); x.out('Complete!\n'); return 0;
};
C.yum = pm('yum'); C.dnf = pm('dnf');
C.rpm = async (x, a) => { if (/a/.test(a[0] || '')) { x.out(joinl([...x.h.packages].sort().map(p => p + '-1.0-1.el9.x86_64'))); return 0; } let rc = 0; a.slice(1).forEach(p => { if (x.h.packages.has(p)) x.out(p + '-1.0-1.el9.x86_64\n'); else { x.out(`package ${p} is not installed\n`); rc = 1; } }); return rc; };
C.systemctl = async (x, a) => {
  const now = a.includes('--now'), [act, ...us] = a.filter(v => v[0] !== '-'), h = x.h; if (act === 'daemon-reload') return 0;
  if (!act || !us.length) { x.err('Too few arguments.'); return 1; } let rc = 0;
  for (const raw of us) {
    const u = raw.replace(/\.service$/, ''), s = h.services[u];
    if (!s) { x.err(act === 'status' ? `Unit ${u}.service could not be found.` : act === 'is-active' ? 'inactive' : `Failed to ${act} ${u}.service: Unit ${u}.service not found.`); rc = 5; continue; }
    if (act === 'status') { x.out(`${s.active ? '●' : '○'} ${u}.service - ${SVC_DESC[u] || u}\n     Loaded: loaded (/usr/lib/systemd/system/${u}.service; ${s.enabled ? 'enabled' : 'disabled'})\n     Active: ${s.active ? 'active (running)' : 'inactive (dead)'}\n`); if (!s.active) rc = 3; continue; }
    if (act === 'is-active') { x.out(s.active ? 'active\n' : 'inactive\n'); if (!s.active) rc = 3; continue; }
    if (act === 'is-enabled') { x.out(s.enabled ? 'enabled\n' : 'disabled\n'); if (!s.enabled) rc = 1; continue; }
    if (!['start', 'stop', 'restart', 'reload', 'enable', 'disable'].includes(act)) { x.err(`Unknown command verb ${act}.`); return 1; }
    if (need(x, `Failed to ${act} ${u}.service: Access denied\nSee system logs and 'systemctl status ${u}.service' for details.`)) return 4;
    if (act === 'enable') { if (!s.enabled) x.say(`Created symlink /etc/systemd/system/multi-user.target.wants/${u}.service → /usr/lib/systemd/system/${u}.service.`); s.enabled = true; if (now) s.active = true; }
    else if (act === 'disable') { s.enabled = false; if (now) s.active = false; } else s.active = act !== 'stop';
    if (u === 'sshd' && s.active && act !== 'enable') h.sshd = parseSshd(h.fs['/etc/ssh/sshd_config'] ? h.fs['/etc/ssh/sshd_config'].c : '');
  }
  return rc;
};
C.service = (x, a) => C.systemctl(x, [a[1], a[0]].filter(Boolean));
C.getenforce = async x => { x.out(x.h.selinux + '\n'); return 0; };
C.sestatus = async x => { x.out(`SELinux status:                 ${x.h.selinux === 'Disabled' ? 'disabled' : 'enabled'}\n`); return 0; };
C.sshd = async (x, a) => { if (need(x, 'sshd: no hostkeys available -- exiting.')) return 1; if (a[0] === '-T') x.out(`permitrootlogin ${parseSshd(x.h.fs['/etc/ssh/sshd_config'].c).root}\n`); return 0; };
C.crontab = async (x, a) => {
  if (!x.h.packages.has('cronie')) { x.err('bash: crontab: command not found'); return 127; }
  const { o, rest } = opts(a, 'u'), u = o.u || x.user; if (o.u && o.u !== x.user && need(x, 'must be privileged to use -u')) return 1; if (!x.h.users[u]) { x.err(`crontab: user '${u}' unknown`); return 1; }
  const cur = x.h.crontabs[u];
  if (o.l) { if (cur === undefined) { x.err(`no crontab for ${u}`); return 1; } x.out(cur); return 0; } if (o.r) { delete x.h.crontabs[u]; return 0; }
  const set = t => { const bad = lines(t).findIndex(l => l.trim() && !/^\s*#/.test(l) && !/^\s*\w+=/.test(l) && !/^\s*(@\w+|([\d*\/,\-]+\s+){4}[\d*\/,\-a-z]+)\s+\S/i.test(l)); if (bad >= 0) { x.err(`"/tmp/crontab.tmp":${bad + 1}: bad minute\nerrors in crontab file, can't install.`); return 1; } x.h.crontabs[u] = t && !t.endsWith('\n') ? t + '\n' : t; return 0; };
  if (o.e) { let t = null; await x.ui.edit('vi', '/tmp/crontab.tmp', cur || '', v => { t = v; return null; }); if (t === null) { x.err('crontab: no changes made to crontab'); return 0; } if (!cur) x.say(`no crontab for ${u} - using an empty one`); x.say('crontab: installing new crontab'); return set(t); }
  if (rest[0] || a[0] === '-') return set(!rest[0] || rest[0] === '-' ? x.stdin || '' : readFile(x.h, x.user, x.path(rest[0]))); x.err('crontab: usage error: file name or - (for stdin) must be specified'); return 1;
};

/* editors */
const editor = kind => async (x, a) => {
  const f = a.find(v => v[0] !== '-' && v[0] !== '+'); if (!f) { x.err(`Tell ${kind} which file to open, for example: ${kind} notes.txt`); return 1; }
  const p = x.path(f), n = x.h.fs[p]; let t = '';
  if (n && n.d) { x.err(`"${f}" is a directory`); return 1; }
  try { t = readFile(x.h, x.user, p); } catch (e) { if (e.message !== 'No such file or directory' || !x.h.fs[dirname(p)]) { x.err(`${kind}: ${f}: ${e.message}`); return 1; } }
  await x.ui.edit(kind, f, t, v => { try { writeFile(x.h, x.user, p, v); return null; } catch (e) { return e.message; } }); return 0;
};
C.vi = editor('vi'); C.vim = C.vi; C.nano = editor('nano');

/* moving between users and machines */
C.sudo = async (x, a) => {
  let u = 'root'; if (a[0] === '-u') { u = a[1]; a = a.slice(2); }
  const auth = async () => {
    if (x.user === 'root' || x.s.sudoOk) return true;
    if (!groupsOf(x.h, x.user).includes('wheel')) { await x.ask(`[sudo] password for ${x.user}: `, true); x.err(`${x.user} is not in the sudoers file.`); return false; }
    for (let i = 0; i < 3; i++) { const p = await x.ask(`[sudo] password for ${x.user}: `, true); if (p === null) return false; if (p === x.h.users[x.user].pw) { x.real.sudoOk = true; return true; } if (i < 2) x.say('Sorry, try again.'); } x.err('sudo: 3 incorrect password attempts'); return false;
  };
  if (!a.length) { x.err('usage: sudo [-u user] command'); return 1; }
  if (!x.h.users[u]) { x.err(`sudo: unknown user: ${u}`); return 1; }
  if (!await auth()) return 1;
  if (a[0] === '-i' || a[0] === '-s') { x.sh.push(x.h.name, u, a[0] === '-i' ? null : x.s.cwd, 'sudo'); return 0; }
  if (a[0] === 'cd') { x.err('sudo: cd: command not found'); return 1; }
  return x.sh.run(a, { ...x, user: u });
};
C.su = async (x, a) => {
  const login = a.some(v => v === '-' || v === '-l'), n = a.find(v => v[0] !== '-') || 'root', u = x.h.users[n];
  if (!u) { x.err(`su: user ${n} does not exist or the user entry does not contain all the required fields`); return 1; }
  if (x.user !== 'root') { const p = await x.ask('Password: ', true); if (!u.pw || p !== u.pw) { x.err('su: Authentication failure'); return 1; } }
  if (/nologin$/.test(u.shell)) { x.err('This account is currently not available.'); return 1; } if (/false$/.test(u.shell)) return 1;
  if (u.exp && u.exp <= today()) { x.err('Your account has expired; please contact your system administrator.\nsu: User account has expired'); return 1; }
  x.sh.push(x.h.name, n, login ? null : x.s.cwd, 'su'); return 0;
};
C.exit = async x => { x.sh.pop(); return 0; }; C.logout = C.exit;
const findHost = n => Object.keys(HOSTS).find(h => n === h || n === h + DOMAIN || n === HOSTS[h].ip || (h === 'jumphost' && n === 'jump_host'));
async function connect(x, target, cmd) {
  let [u, hn] = target.includes('@') ? target.split('@') : [x.user, target]; const to = hn === 'localhost' ? x.h.name : findHost(hn);
  if (!to) { x.err(`ssh: Could not resolve hostname ${hn}: Name or service not known`); return null; }
  const h = x.world.hosts[to]; if (!h.services.sshd.active) { x.err(`ssh: connect to host ${hn} port 22: Connection refused`); return null; }
  const home = x.h.users[x.user].home, kh = home + '/.ssh/known_hosts';
  if (!x.h.fs[kh] || !x.h.fs[kh].c.includes(to + ' ')) {
    x.say(`The authenticity of host '${hn} (${HOSTS[to].ip})' can't be established.\nED25519 key fingerprint is SHA256:${rnd(43)}.`); let r = await x.ask('Are you sure you want to continue connecting (yes/no/[fingerprint])? ');
    while (r !== null && !/^(yes|no)$/.test(r)) r = await x.ask("Please type 'yes', 'no' or the fingerprint: "); if (r !== 'yes') { x.err('Host key verification failed.'); return null; }
    if (!x.h.fs[home + '/.ssh']) x.h.fs[home + '/.ssh'] = { d: true, m: 0o700, o: x.user, g: primaryGroup(x.h, x.user), t: Date.now() };
    x.h.fs[kh] = { c: (x.h.fs[kh] ? x.h.fs[kh].c : '') + `${to} ssh-ed25519 ${rnd(40)}\n`, m: 0o600, o: x.user, g: primaryGroup(x.h, x.user), t: Date.now() }; x.say(`Warning: Permanently added '${hn}' (ED25519) to the list of known hosts.`);
  }
  const acc = h.users[u], rootOk = u !== 'root' || h.sshd.root === 'yes'; let ok = false;
  const key = acc && (u !== 'root' || h.sshd.root !== 'no') && ['id_ed25519', 'id_rsa'].map(k => home + '/.ssh/' + k).find(k => { if (!x.h.fs[k] || !x.h.fs[k + '.pub']) return false; const d = h.fs[acc.home + '/.ssh'], f = h.fs[acc.home + '/.ssh/authorized_keys'], pub = x.h.fs[k + '.pub'].c.split(' ')[1]; return d && f && !(d.m & 0o022) && !(f.m & 0o022) && f.c.includes(pub); });
  if (key) { const ph = x.world.keys[x.h.fs[key + '.pub'].c.split(' ')[1]]; ok = !ph || await x.ask(`Enter passphrase for key '${key}': `, true) === ph; if (ok) x.usedKey = true; }
  for (let i = 0; !ok && i < 3; i++) { const p = await x.ask(`${u}@${hn}'s password: `, true); if (p === null) return null; if (acc && acc.pw && p === acc.pw && rootOk) ok = true; else if (i < 2) x.say('Permission denied, please try again.'); }
  if (!ok) { x.err(`${u}@${hn}: Permission denied (publickey,gssapi-keyex,gssapi-with-mic,password).`); return null; }
  if (acc.exp && acc.exp <= today()) { x.err('Your account has expired; please contact your system administrator.\nConnection closed by ' + HOSTS[to].ip); return null; }
  if (/(nologin|false)$/.test(acc.shell)) { x.err(`This account is currently not available.\nConnection to ${hn} closed.`); return null; } return { to, u, hn };
}
C.ssh = async (x, a) => {
  const opt = []; while (a[0] && a[0][0] === '-') { const f = a.shift(); opt.push(f); if (/^-[iopl]$/.test(f)) { const v = a.shift(); if (f === '-l') a[0] = v + '@' + a[0]; } }
  if (!a[0]) { x.err('usage: ssh [-i identity_file] [-p port] destination [command]\nExample: ssh tony@stapp01'); return 255; }
  const r = await connect(x, a[0]); if (!r) return 255; const cmd = a.slice(1).join(' ');
  x.sh.push(r.to, r.u, null, 'ssh', r.hn); x.sh.top().viaKey = !!x.usedKey;
  if (cmd) { const o = await x.sh.line(cmd, x.stdin); x.out(o.out); x.sh.stack.pop(); return o.code; } return 0;
};
C['ssh-keygen'] = async (x, a) => {
  const { o } = opts(a, 'tbfNCm'), t = o.t || 'rsa', home = x.h.users[x.user].home; if (!['rsa', 'ed25519'].includes(t)) { x.err(`unknown key type ${t}`); return 1; }
  x.say(`Generating public/private ${t} key pair.`); const def = `${home}/.ssh/id_${t}`; let f = o.f || await x.ask(`Enter file in which to save the key (${def}): `); if (f === null) return 1; f = x.path(f || def);
  if (x.h.fs[f]) { x.say(`${f} already exists.`); if (!/^y/i.test(await x.ask('Overwrite (y/n)? ') || '')) return 1; }
  let ph = o.N; if (ph === undefined) { ph = await x.ask('Enter passphrase (empty for no passphrase): ', true); if (await x.ask('Enter same passphrase again: ', true) !== ph) { x.err('Passphrases do not match.  Try again.'); return 1; } if (ph === null) return 1; }
  if (!x.h.fs[dirname(f)] && dirname(f) === home + '/.ssh') x.h.fs[dirname(f)] = { d: true, m: 0o700, o: x.user, g: primaryGroup(x.h, x.user), t: Date.now() };
  const k = 'AAAA' + rnd(60); if (ph) x.world.keys[k] = ph;
  try { writeFile(x.h, x.user, f, `-----BEGIN OPENSSH PRIVATE KEY-----\n${rnd(60)}\n-----END OPENSSH PRIVATE KEY-----\n`); x.h.fs[f].m = 0o600; writeFile(x.h, x.user, f + '.pub', `ssh-${t} ${k} ${o.C || x.user + '@' + x.h.name}\n`); } catch (e) { x.err(`Saving key "${f}" failed: ${e.message}`); return 1; }
  x.out(`Your identification has been saved in ${f}\nYour public key has been saved in ${f}.pub\n`); return 0;
};
C['ssh-copy-id'] = async (x, a) => {
  const { o, rest } = opts(a, 'ipo'), home = x.h.users[x.user].home; let f = o.i ? x.path(o.i.replace(/(\.pub)?$/, '.pub')) : ['id_ed25519.pub', 'id_rsa.pub'].map(k => home + '/.ssh/' + k).find(k => x.h.fs[k]);
  if (!f || !x.h.fs[f]) { x.err('/usr/bin/ssh-copy-id: ERROR: No identities found'); return 1; } if (!rest[0]) { x.err('Usage: ssh-copy-id user@host'); return 1; }
  const r = await connect(x, rest[0]); if (!r) return 1; const h = x.world.hosts[r.to], d = h.users[r.u].home + '/.ssh', g = primaryGroup(h, r.u), pub = x.h.fs[f].c;
  if (!h.fs[d]) h.fs[d] = { d: true, m: 0o700, o: r.u, g, t: Date.now() }; const ak = d + '/authorized_keys'; if (!h.fs[ak]) h.fs[ak] = { c: '', m: 0o600, o: r.u, g, t: Date.now() };
  if (h.fs[ak].c.includes(pub.trim())) { x.out('/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.\n'); return 0; }
  h.fs[ak].c += pub; x.out(`\nNumber of key(s) added: 1\n\nNow try logging into the machine, with:   "ssh '${rest[0]}'"\n`); return 0;
};
C.ping = async (x, a) => { const { rest } = opts(a, 'c'), h = findHost(rest[0] || ''); if (!h) { x.err(`ping: ${rest[0]}: Name or service not known`); return 2; } x.out(`PING ${h} (${HOSTS[h].ip}) 56(84) bytes of data.\n64 bytes from ${h} (${HOSTS[h].ip}): icmp_seq=1 ttl=64 time=0.08 ms\n\n--- ${h} ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss\n`); return 0; };
C.which = async (x, a) => { let rc = 0; a.forEach(c => { if (C[c]) x.out('/usr/bin/' + c + '\n'); else { x.err(`/usr/bin/which: no ${c} in (/usr/local/bin:/usr/bin:/usr/sbin)`); rc = 1; } }); return rc; };
C.man = async (x, a) => { const g = root.GLOSSARY || {}; const t = g[a[0]]; x.out(t ? `${a[0]} - ${t}\n` : `No manual entry for ${a[0] || ''} in this practice terminal.\n`); return t ? 0 : 1; };
C.help = async x => { x.out('Commands you can practise here:\n' + Object.keys(C).filter(c => !['true', 'false', 'help', 'll', 'egrep', 'less', 'more'].includes(c)).sort().join('  ') + '\n\nType  man <command>  for a one-line explanation.\n'); return 0; };
C.bash = async (x, a) => { if (!a[0]) { x.sh.push(x.h.name, x.user, x.s.cwd, 'su'); return 0; } if (a[0] === '-c') return x.sh.sub(a[1], x); try { return await x.sh.script(readFile(x.h, x.user, x.path(a[0])), x); } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`bash: ${a[0]}: ${e.message}`); return e.message === 'Permission denied' ? 126 : 127; } };
C.sh = C.bash;

/* ---------- the shell itself ---------- */
class Shell {
  constructor(world, ui, start) { this.world = world; this.ui = ui; this.stack = []; const h = start || 'jumphost'; this.push(h, HOSTS[h].user, null, 'start'); }
  top() { return this.stack[this.stack.length - 1]; }
  push(host, user, cwd, via, as) { const u = this.world.hosts[host].users[user]; let c = cwd || u.home; if (!this.world.hosts[host].fs[c]) c = '/'; this.stack.push({ host, user, cwd: c, via, as, env: { HOME: u.home, USER: user, SHELL: u.shell, HOSTNAME: host, PATH: '/usr/local/bin:/usr/bin:/usr/sbin', '?': 0 } }); }
  pop() { const s = this.top(); if (this.stack.length === 1) { this.ui.write('You are already on the first machine. (In KodeKloud, "exit" here would end your terminal.)\n', 'tip'); return; } this.stack.pop(); if (s.via === 'box') this.ui.write('exit\n'); if (s.via === 'ssh') this.ui.write(`logout\nConnection to ${s.as} closed.\n`); }
  prompt() { const s = this.top(), H = this.world.hosts[s.host], home = H.users[s.user].home; if (H.box) return `root@${s.host}:${s.cwd}# `; const d = s.cwd === home ? '~' : basename(s.cwd); return `[${s.user}@${s.host} ${d}]${s.user === 'root' ? '#' : '$'} `; }
  ctx(s, o) {
    const h = this.world.hosts[s.host];
    return { sh: this, world: this.world, ui: this.ui, h, s, real: s, user: s.user, stdin: o.stdin, out: o.out, err: o.err, say: t => this.ui.write(t + '\n'), ask: (t, hid) => this.ui.prompt(t, hid), path: p => resolve(s.cwd, p) };
  }
  async run(argv, x) {
    const name = argv[0], h = x.h;
    if (name.includes('/')) {
      const std = /^\/(usr\/)?s?bin\/(\S+)$/.exec(name); if (std && C[std[2]]) return C[std[2]](x, argv.slice(1));
      const p = x.path(name); try { reach(h, x.user, p); const n = h.fs[p]; if (!n) fail('No such file or directory'); if (n.d) fail('Is a directory'); if (!mayNode(h, x.user, n, 1)) fail('Permission denied'); return await this.script(readFile(h, x.user, p), x); }
      catch (e) { if (!(e instanceof ShErr)) throw e; x.err(`bash: ${name}: ${e.message}`); return e.message === 'Permission denied' ? 126 : 127; }
    }
    if (!C[name]) {
      x.err(`bash: ${name}: command not found`); const near = Object.keys(C).map(c => [editDistance(name, c), c]).filter(v => v[0] <= (name.length > 4 ? 2 : 1)).sort((p, q) => p[0] - q[0])[0];
      if (near) this.ui.write(`Did you mean "${near[1]}"?\n`, 'tip'); return 127;
    }
    try { return await C[name](x, argv.slice(1)); } catch (e) { if (!(e instanceof ShErr)) throw e; x.err(e.message.includes(': ') ? e.message : `${name}: ${e.message}`); return 2; }
  }
  async script(text, x) { let rc = 0; for (const l of lines(text)) { if (!l.trim() || /^\s*#/.test(l)) continue; rc = await this.sub(l, x); } return rc; }
  async sub(line, x) { const s = { ...x.s, user: x.user, env: { ...x.s.env, USER: x.user } }; const r = await this.exec(line, s, x.stdin); x.out(r.out); return r.code; }
  async line(line, stdin) { return this.exec(line, this.top(), stdin); }
  expand(toks, s) {
    const h = this.world.hosts[s.host], out = [];
    for (const t of toks) {
      let w = t.w; if (!t.q && /^~(\/|$)/.test(w)) w = h.users[s.user].home + w.slice(1);
      if (!t.q && /[*?]/.test(w)) { const p = resolve(s.cwd, w), d = dirname(p), re = glob(basename(p)); const n = h.fs[d]; const hit = n && n.d && mayNode(h, s.user, n, 4) ? children(h, d).filter(k => re.test(k) && (k[0] !== '.' || basename(p)[0] === '.')) : []; if (hit.length) { const pre = w.includes('/') ? w.slice(0, w.lastIndexOf('/') + 1) : ''; hit.forEach(k => out.push(pre + k)); continue; } }
      out.push(w);
    }
    return out;
  }
  async exec(line, s, stdin0) {
    let all = ''; const h = this.world.hosts[s.host]; if (/^\s*(for|while|if|function)\b/.test(line)) { this.ui.write('Loops and if-blocks are not supported in this practice terminal. Run the commands one at a time.\n', 'err'); return { out: '', code: 2 }; }
    const toks = tokenize(line, s.env), seq = []; let cur = { pipe: [[]], join: ';' };
    for (const t of toks) { if (t.op === ';' || t.op === '&&' || t.op === '||' || t.op === '&') { seq.push(cur); cur = { pipe: [[]], join: t.op }; } else if (t.op === '|') cur.pipe.push([]); else cur.pipe[cur.pipe.length - 1].push(t); } seq.push(cur);
    let code = 0;
    for (const c of seq) {
      if (c.pipe.length === 1 && !c.pipe[0].length) continue; if (c.pipe.some(p => !p.length)) fail("bash: syntax error near unexpected token `|'"); if (c.join === '&&' && code !== 0) continue; if (c.join === '||' && code === 0) continue;
      let stdin = stdin0;
      for (let k = 0; k < c.pipe.length; k++) {
        const words = [], red = []; const P = c.pipe[k]; for (let i = 0; i < P.length; i++) { if (P[i].op) { if (/&\d$/.test(P[i].op)) red.push([P[i].op]); else { if (!P[i + 1] || P[i + 1].op) fail("bash: syntax error near unexpected token `newline'"); red.push([P[i].op, this.expand([P[++i]], s)[0]]); } } else words.push(P[i]); }
        let out = '', errs = ''; const last = k === c.pipe.length - 1; let toFile = null, errFile = null, merge = false, bad = false;
        for (const [op, f] of red) {
          if (/&1$/.test(op)) { merge = true; continue; } if (op === '<') { try { stdin = readFile(h, s.user, resolve(s.cwd, f)); } catch (e) { this.ui.write(`bash: ${f}: ${e.message}\n`, 'err'); bad = true; } continue; }
          const app = op.endsWith('>>'); if (f !== '/dev/null') { try { writeFile(h, s.user, resolve(s.cwd, f), '', app); } catch (e) { this.ui.write(`bash: ${f}: ${e.message}\n`, 'err'); bad = true; continue; } } if (op[0] === '2') errFile = f; else { toFile = f; if (op[0] === '&') merge = true; }
        }
        if (bad) { code = 1; stdin = ''; continue; } const argv = this.expand(words, s); if (!argv.length) continue;
        const live = last && !toFile && s === this.top(); // print as we go so prompts appear in the right order
        const x = this.ctx(s, { stdin, out: t => { if (live && !merge) this.ui.write(t); else out += t; if (live) all += t; }, err: t => { t += '\n'; if (merge) { out += t; if (live) all += t; } else if (errFile) errs += t; else this.ui.write(t, 'err'); this.errText = (this.errText || '') + t; } });
        code = await this.run(argv, x); s.env['?'] = code;
        if (errFile && errFile !== '/dev/null') writeFile(h, s.user, resolve(s.cwd, errFile), errs, true);
        if (toFile) { if (toFile !== '/dev/null') writeFile(h, s.user, resolve(s.cwd, toFile), out, true); out = ''; } if (last) { if (live && merge) this.ui.write(out); else if (!live) all += out; } stdin = out;
      }
    }
    return { out: all, code };
  }
  async enter(line) {
    if (!line.trim()) return null; const s = this.top(), at = { host: s.host, user: s.user }; this.errText = ''; let r;
    try { r = await this.exec(line, s); } catch (e) { if (!(e instanceof ShErr)) throw e; this.ui.write(e.message + '\n', 'err'); this.errText += e.message; r = { out: '', code: 2 }; }
    if (s === this.top() || this.stack.length) this.stack.forEach(z => { z.env['?'] = r.code; });
    const rec = { ...at, line: line.trim(), code: r.code, out: r.out, err: this.errText, now: { host: this.top().host, user: this.top().user, viaKey: !!this.top().viaKey } }; this.world.log.push(rec); return rec;
  }
  complete(text) { // Tab key
    const m = /(\S*)$/.exec(text)[1], s = this.top(), h = this.world.hosts[s.host], first = !/\S\s/.test(text.replace(/^\s*sudo\s+/, '')); let c, pre = '';
    if (first && !m.includes('/')) c = Object.keys(C).filter(k => k.startsWith(m)).map(k => k + ' ');
    else { pre = m.includes('/') ? m.slice(0, m.lastIndexOf('/') + 1) : ''; const d = resolve(s.cwd, (pre || '.').replace(/^~/, h.users[s.user].home)); const n = h.fs[d]; c = n && n.d && mayNode(h, s.user, n, 4) ? children(h, d).filter(k => k.startsWith(m.slice(pre.length)) && (k[0] !== '.' || m.slice(pre.length)[0] === '.')).map(k => k + (h.fs[resolve(d, k)].d ? '/' : ' ')) : []; }
    if (!c.length) return { text, options: [] }; let p = c[0]; for (const k of c) while (!k.startsWith(p)) p = p.slice(0, -1); return { text: text.slice(0, text.length - m.length) + pre + (p || m.slice(pre.length)), options: c.length > 1 ? c.map(k => k.trim()) : [] };
  }
}

/* ---------- vi and nano ---------- */
class Editor {
  constructor(kind, name, text, save) { Object.assign(this, { kind, name, save, L: text === '' ? [''] : lines(text), y: 0, x: 0, mode: kind === 'nano' ? 'insert' : 'normal', cmd: '', msg: text === '' ? `"${name}" [New File]` : `"${name}" ${lines(text).length}L`, dirty: false, done: false, undo: [], yank: null, pend: '', find: '' }); }
  text() { return this.L.length === 1 && this.L[0] === '' ? '' : this.L.join('\n') + '\n'; }
  snap() { this.undo.push([this.L.slice(), this.y, this.x]); if (this.undo.length > 200) this.undo.shift(); this.dirty = true; }
  clamp() { this.y = Math.max(0, Math.min(this.y, this.L.length - 1)); this.x = Math.max(0, Math.min(this.x, this.L[this.y].length - (this.mode === 'normal' ? 1 : 0))); if (this.x < 0) this.x = 0; }
  write() { const e = this.save(this.text()); if (e) { this.msg = `"${this.name}" E212: Can't open file for writing (${e})`; return false; } this.dirty = false; this.msg = `"${this.name}" ${this.L.length}L written`; return true; }
  move(k) { if (k === 'ArrowLeft') this.x--; if (k === 'ArrowRight') this.x++; if (k === 'ArrowUp') this.y--; if (k === 'ArrowDown') this.y++; if (k === 'Home') this.x = 0; if (k === 'End') this.x = 1e9; if (k === 'PageUp') this.y -= 12; if (k === 'PageDown') this.y += 12; this.clamp(); }
  paste(t) { if (this.mode !== 'insert') { this.msg = 'Press i first, then paste'; return; } this.snap(); t.replace(/\r/g, '').split('\n').forEach((p, i) => { if (i) this.nl(); const l = this.L[this.y]; this.L[this.y] = l.slice(0, this.x) + p + l.slice(this.x); this.x += p.length; }); }
  nl() { const l = this.L[this.y]; this.L[this.y] = l.slice(0, this.x); this.L.splice(this.y + 1, 0, l.slice(this.x)); this.y++; this.x = 0; }
  type(k) {
    const l = this.L[this.y];
    if (k === 'Enter') { this.snap(); this.nl(); } else if (k === 'Backspace') { this.snap(); if (this.x) { this.L[this.y] = l.slice(0, this.x - 1) + l.slice(this.x); this.x--; } else if (this.y) { this.x = this.L[this.y - 1].length; this.L[this.y - 1] += l; this.L.splice(this.y, 1); this.y--; } }
    else if (k === 'Delete') { this.snap(); if (this.x < l.length) this.L[this.y] = l.slice(0, this.x) + l.slice(this.x + 1); else if (this.y < this.L.length - 1) { this.L[this.y] += this.L[this.y + 1]; this.L.splice(this.y + 1, 1); } }
    else if (k === 'Tab') this.paste('    '); else if (k.length === 1) { this.snap(); this.L[this.y] = l.slice(0, this.x) + k + l.slice(this.x); this.x++; } else this.move(k);
  }
  search(from) { const re = (() => { try { return toRegex(this.find); } catch (e) { return null; } })(); if (!re) return; for (let i = 0; i <= this.L.length; i++) { const y = (this.y + i) % this.L.length, off = i === 0 ? this.x + (from ? 1 : 0) : 0, m = this.L[y].slice(off).search(re); if (m >= 0) { this.y = y; this.x = off + m; this.msg = '/' + this.find; return; } } this.msg = `E486: Pattern not found: ${this.find}`; }
  key(k, ctrl) {
    if (this.kind === 'nano') {
      if (this.mode === 'ask') { if (/^y$/i.test(k)) { if (this.write()) this.done = true; else this.mode = 'insert'; } else if (/^n$/i.test(k)) this.done = true; else if (ctrl || k === 'Escape') this.mode = 'insert'; return; }
      if (ctrl) { if (k === 'x') { if (this.dirty) { this.mode = 'ask'; this.msg = 'Save modified buffer? Press Y for yes, N for no'; } else this.done = true; } if (k === 'o' || k === 's') this.write(); if (k === 'k') { this.snap(); this.L.splice(this.y, 1); if (!this.L.length) this.L = ['']; this.clamp(); } return; }
      this.msg = ''; this.type(k); return;
    }
    if (ctrl && k === '[') k = 'Escape'; else if (ctrl && k === 'c') k = 'Escape'; else if (ctrl) return;
    if (this.mode === 'insert') { if (k === 'Escape') { this.mode = 'normal'; this.x--; this.clamp(); this.msg = ''; } else this.type(k); return; }
    if (this.mode === 'cmd') { if (k === 'Escape') { this.mode = 'normal'; this.cmd = ''; } else if (k === 'Backspace') { this.cmd = this.cmd.slice(0, -1); if (!this.cmd) this.mode = 'normal'; } else if (k === 'Enter') { const c = this.cmd; this.cmd = ''; this.mode = 'normal'; if (c[0] === '/') { this.find = c.slice(1); this.search(true); } else this.ex(c.slice(1).trim()); } else if (k.length === 1) this.cmd += k; return; }
    const l = this.L[this.y], ins = () => { this.mode = 'insert'; this.msg = ''; }; const p = this.pend; this.pend = '';
    if (p + k === 'dd') { this.snap(); this.yank = this.L.splice(this.y, 1)[0]; if (!this.L.length) this.L = ['']; this.clamp(); return; } if (p + k === 'yy') { this.yank = l; this.msg = '1 line copied'; return; } if (p + k === 'gg') { this.y = 0; this.clamp(); return; } if (p + k === 'dw') { this.snap(); this.L[this.y] = l.slice(0, this.x) + l.slice(this.x).replace(/^(\w+|\W)\s*/, ''); this.clamp(); return; }
    switch (k) {
      case 'i': case 'Insert': ins(); break; case 'a': ins(); this.x++; this.clamp(); break; case 'A': ins(); this.x = l.length; break; case 'I': ins(); this.x = 0; break;
      case 'o': this.snap(); this.L.splice(this.y + 1, 0, ''); this.y++; this.x = 0; ins(); break; case 'O': this.snap(); this.L.splice(this.y, 0, ''); this.x = 0; ins(); break;
      case 'x': case 'Delete': this.snap(); this.L[this.y] = l.slice(0, this.x) + l.slice(this.x + 1); this.clamp(); break; case 'D': this.snap(); this.L[this.y] = l.slice(0, this.x); this.clamp(); break;
      case 'd': case 'y': case 'g': this.pend = k; break; case 'p': if (this.yank !== null) { this.snap(); this.L.splice(this.y + 1, 0, this.yank); this.y++; this.x = 0; } break;
      case 'u': { const u = this.undo.pop(); if (u) { [this.L, this.y, this.x] = u; this.clamp(); } else this.msg = 'Already at oldest change'; break; }
      case 'h': this.move('ArrowLeft'); break; case 'l': case ' ': this.move('ArrowRight'); break; case 'k': this.move('ArrowUp'); break; case 'j': case 'Enter': this.move('ArrowDown'); break; case 'G': this.y = 1e9; this.clamp(); break; case '0': this.move('Home'); break; case '$': this.move('End'); break;
      case 'w': { const m = /^\w*\W+(?=\w)/.exec(l.slice(this.x)); if (m) this.x += m[0].length; else if (this.y < this.L.length - 1) { this.y++; this.x = 0; } this.clamp(); break; } case 'n': if (this.find) this.search(true); break;
      case ':': case '/': this.mode = 'cmd'; this.cmd = k; this.msg = ''; break; case 'Escape': this.msg = ''; break; default: this.move(k);
    }
  }
  ex(c) {
    if (/^\d+$/.test(c)) { this.y = c - 1; this.x = 0; this.clamp(); return; } const s = /^(%?)(s\W.*)$/.exec(c);
    if (s) { try { const z = sedCompile(s[2]); this.snap(); if (s[1]) this.L = this.L.map(l => z.run(l).l); else this.L[this.y] = z.run(this.L[this.y]).l; this.clamp(); } catch (e) { this.msg = e.message; } return; }
    if (/^set\b/.test(c)) return; if (/^(w|w!)$/.test(c)) { this.write(); return; } if (/^(wq|wq!|x|x!)$/.test(c)) { if (this.write()) this.done = true; return; } if (c === 'q!') { this.done = true; return; }
    if (c === 'q') { if (this.dirty) this.msg = 'E37: No write since last change (add ! to override)'; else this.done = true; return; } this.msg = `E492: Not an editor command: ${c}`;
  }
}

root.SIM = { H: { fail, ShErr, opts, resolve, dirname, basename, children, primaryGroup, lines, joinl, mayNode, reach, content, makeHost, findHost, rnd, need, PACKAGES, SVC_DESC }, HOSTS, DOMAIN, makeWorld, Shell, Editor, readFile, writeFile, groupsOf, modeStr, C };
if (typeof module !== 'undefined') module.exports = root.SIM;
})(typeof window !== 'undefined' ? window : globalThis);
