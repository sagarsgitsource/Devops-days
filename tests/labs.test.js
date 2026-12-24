/* Solves every lab with its own hints, in both versions, and checks that an untouched lab does not pass.
   Run: node tests/labs.test.js            (all labs)
        node tests/labs.test.js day-7      (one lab) */
const { LABS, prepare, S } = require('../labs/kit.js');
['linux', 'git', 'docker', 'kubernetes', 'ansible-terraform'].forEach(f => require(`../labs/${f}.js`));
const only = process.argv[2];
let bad = 0, n = 0;
(async () => {
  for (const l of LABS) for (const own of [false, true]) {
    if (only && l.id !== only) continue;
    n++; let cur = null, buf = ''; const problems = [];
    const ui = {
      write: t => { buf += t; }, clear() {},
      prompt: async t => { buf += t; const m = /password for (\w+)|(\w+)@[\w.-]+'s password/.exec(t); if (m) return (Object.values(S.HOSTS).find(h => h.user === (m[1] || m[2])) || {}).pw || 'x'; if (/yes\/no|Enter a value/.test(t)) return 'yes'; return /y\/N|Y\/n|y\/n/.test(t) ? 'y' : ''; },
      edit: async (kind, name, text, save) => { const e = save(cur.edit ? cur.edit(text) : cur.body); if (e) problems.push('save: ' + e); },
    };
    try {
      const { def, world, shell } = await prepare(l, own, ui);
      if (def.checks.some(c => c.ok(world))) problems.push('a check passes before any work: ' + def.checks.find(c => c.ok(world)).t);
      let from = 0;
      for (const [i, s] of def.steps.entries()) {
        cur = s; let c = s.cmd; if (s.sub) { const [a, b] = s.sub(world); c = c.replace(a, b); }
        const b0 = buf.length; await shell.enter(c);
        if (!s.ok(world, from)) { problems.push(`step ${i + 1} "${c}" not accepted:\n${buf.slice(b0).slice(-600)}`); break; }
        from = world.log.length - 1;
      }
      def.checks.forEach(c => { if (!c.ok(world)) problems.push('check failed: ' + c.t); });
    } catch (e) { problems.push(e.stack.split('\n').slice(0, 5).join('\n')); }
    if (problems.length) { bad++; console.log(`FAIL ${l.id} (${own ? 'own' : 'guided'})\n  ${problems.join('\n  ')}`); }
  }
  console.log(`${n - bad} of ${n} lab runs passed (${LABS.length} labs, ${LABS.filter(l => l.day).length} KodeKloud days)`);
  process.exit(bad ? 1 : 0);
})();
