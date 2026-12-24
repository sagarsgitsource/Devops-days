/* Shared helpers for all labs. Each lab has two sets of values: the first is guided, the second is "on your own". */
(function (root) {
'use strict';
const S = typeof module !== 'undefined' ? require('../tools.js') : root.SIM;
const LABS = [];
const K = { S, LABS };
K.lab = (id, topic, day, title, vals, make) => LABS.push({ id, topic, day, title, vals, make });
/* steps and checks */
const has = (line, cmd) => cmd.split(/\s+/).every(p => line.split(/\s+/).includes(p));
K.ran = (cmd, o) => (w, from) => w.log.slice(from || 0).some(l => (cmd instanceof RegExp ? cmd.test(l.line) : has(l.line, cmd)) && ((o && o.any) || l.code === 0) && (!o || !o.host || l.host === o.host));
K.at = (host, user) => w => { const l = w.log[w.log.length - 1]; return !!l && l.now.host === host && (!user || l.now.user === user); };
K.st = (t, why, cmd, ok, extra) => ({ t, why, cmd, ok: ok || K.ran(cmd), ...(extra || {}) });
K.file = (name, body, extra) => ({ file: name, body, ...(extra || {}) });
K.ck = (t, ok) => ({ t, ok: w => !!ok(w) });
/* looking at and preparing the servers */
const H = K.H = (w, h) => w.hosts[h];
const F = K.F = (w, h, p) => H(w, h).fs[p];
const txt = K.txt = (w, h, p) => { const f = F(w, h, p); return f && !f.d ? S.H.content(H(w, h), f) || '' : ''; };
const mkd = K.mkd = (w, h, p, o, m) => { let q = ''; p.split('/').slice(1).forEach(s => { q += '/' + s; if (!H(w, h).fs[q]) H(w, h).fs[q] = { d: true, m: m || 0o755, o: o || 'root', g: o || 'root' }; }); };
K.put = (w, h, p, c, o, m) => { mkd(w, h, S.H.dirname(p), o); H(w, h).fs[p] = { c, m: m === undefined ? 0o644 : m, o: o || 'root', g: o || 'root', t: Date.now() }; };
const W = K.W = { stapp01: 'tony', stapp02: 'steve', stapp03: 'banner', ststor01: 'natasha' };
const NM = K.NM = { stapp01: 'App Server 1', stapp02: 'App Server 2', stapp03: 'App Server 3', ststor01: 'Storage Server' };
K.APPS = ['stapp01', 'stapp02', 'stapp03'];
K.login = h => K.st(`Log in to ${NM[h]}.`, `The job is on ${NM[h]}, so your commands must run there. The user there is ${W[h]} and the password is ${S.HOSTS[h].pw}. The first time, type yes when it asks if you trust the server. Nothing appears while you type the password. That is normal.`, `ssh ${W[h]}@${h}`, K.at(h));
K.toRoot = h => K.st('Become root (the admin user).', 'The files here belong to root. "sudo su" makes you root until you type exit. The $ at the end of the prompt changes to #.', 'sudo su', K.at(h, 'root'));
/* docker */
const D = K.D = (w, h) => S.dk(H(w, h));
K.con = (w, h, n) => D(w, h).cs.find(c => c.name === n);
K.img = (w, h, r) => S.findImg(D(w, h), r);
/* kubernetes */
const kg = K.kg = (w, k, n, ns) => S.kget(w, k, n, ns);
const podUp = K.podUp = (w, p) => !!p && S.podState(w, p)[0] === 'Running';
K.depUp = (w, n) => { const d = kg(w, 'Deployment', n); if (!d) return false; const p = S.podsOf(w, d); return p.length > 0 && p.every(q => podUp(w, q)); };
K.kapply = (w, y) => S.parseYaml(y).forEach(o => S.kput(w, o, 'default'));
/* terraform */
K.TF = '/home/bob/terraform';
K.tfFind = (w, type, f) => Object.entries((w.tf[K.TF] || { st: {} }).st).some(([k, v]) => k.startsWith(type + '.') && f(v));

/* a fresh set of servers for one lab */
K.prepare = async (l, own, ui) => {
  const def = l.make(l.vals[own ? 1 : 0]), w = S.makeWorld();
  if (def.setup) def.setup(w);
  const mute = { write() {}, clear() {}, prompt: async () => null, edit: async () => {} };
  for (const [h, c] of def.running || []) { const s = new S.Shell(w, mute, h); s.push(h, 'root', null, 'su'); await s.exec(c, s.top()); }
  w.log = [];
  return { def, world: w, shell: new S.Shell(w, ui, def.start) };
};
root.LABKIT = K;
if (typeof module !== 'undefined') module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
