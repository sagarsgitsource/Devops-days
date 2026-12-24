(function (root) {
'use strict';
const { S, lab, st, ck, ran, at, file, H, F, txt, mkd, put, login, toRoot } = typeof module !== 'undefined' ? require('./kit.js') : root.LABKIT;
const { tip, treeOf, logOf, ancestors } = S;
const repo = (w, h, d) => S.repoAt(H(w, h), d);
const idOf = (r, m) => Object.values(r.commits).find(c => c.msg === m).id.slice(0, 7);

/* ---------------- basics (on the jump host) ---------------- */
lab('git-first', 'git', 0, 'Your first commit', [{ d: 'website', f: 'index.html' }, { d: 'notes', f: 'todo.txt' }], v => { const d = '/home/thor/' + v.d, r = w => repo(w, 'jumphost', d), saved = w => r(w) && v.f in treeOf(r(w), tip(r(w))); return {
  goal: 'Git is a save button that remembers every save. Each save is called a commit, and you can go back to any of them.',
  ticket: [`Make a git repository in ${d}`, `Commit a file named ${v.f}`],
  steps: [
    st('Make a folder.', 'A normal folder.', `mkdir ${v.d}`, w => !!F(w, 'jumphost', d)),
    st('Go into it.', 'Git commands work on the folder you are standing in.', `cd ${v.d}`),
    st('Turn it into a repository.', 'Git creates a hidden folder .git, where it stores all saves.', 'git init', w => !!r(w)),
    st('Create a file.', 'Something to save.', `echo "hello" > ${v.f}`, w => !!F(w, 'jumphost', `${d}/${v.f}`)),
    st('Ask git what it sees.', 'You will use git status all the time. "Untracked" means: new file, git does not follow it yet.', 'git status'),
    st('Choose what to save.', 'git add is like putting things in a box. Nothing is saved yet.', `git add ${v.f}`, w => r(w) && v.f in r(w).index),
    st('Save it.', 'git commit closes the box and writes a label on it. -m is the label (the message).', 'git commit -m "first save"', saved),
    st('See the history.', 'Each commit has an ID (letters and numbers), an author, and your message.', 'git log')],
  checks: [ck('The folder is a git repository', r), ck(`${v.f} is committed`, saved)],
}; });

lab('git-branches', 'git', 0, 'Branches: try things safely', [{ b: 'new-menu', f: 'menu.html' }, { b: 'dark-mode', f: 'dark.css' }], v => { const d = '/home/thor/shop', r = w => repo(w, 'jumphost', d), merged = w => v.f in treeOf(r(w), r(w).branches.master); return {
  goal: 'A branch is a separate line of work. You can break things there, and the main line (master) stays safe.',
  ticket: [`In ~/shop, create a branch ${v.b}`, `Commit a new file ${v.f} there`, 'Merge that branch into master'],
  setup: w => S.seedRepo(H(w, 'jumphost'), d, 'thor', [['first version', { 'index.html': '<h1>Shop</h1>\n' }]]),
  steps: [
    st('Go into the project.', 'It is already a git repository.', 'cd shop'),
    st('See the branches.', 'The star shows the branch you are on.', 'git branch'),
    st('Create a branch and move to it.', '-b means "create it first". Without -b you only move to a branch that already exists.', `git checkout -b ${v.b}`, w => r(w).head === v.b),
    st('Create a file.', 'This change exists only on this branch.', `echo "new idea" > ${v.f}`, w => !!F(w, 'jumphost', `${d}/${v.f}`)),
    st('Put it in the box.', 'The dot means "everything that changed in this folder".', 'git add .', w => v.f in r(w).index),
    st('Save it.', 'This commit is on your branch.', 'git commit -m "add new idea"', w => !!r(w).branches[v.b] && v.f in treeOf(r(w), r(w).branches[v.b])),
    st('Go back to master.', 'If you type ls now, your new file is gone. It is safe on the other branch.', 'git checkout master', w => r(w).head === 'master'),
    st('Bring the work into master.', 'Merge always means: bring THAT branch into the one I am on now.', `git merge ${v.b}`, merged)],
  checks: [ck(`Branch ${v.b} exists`, w => r(w).branches[v.b]), ck(`master contains ${v.f}`, merged)],
}; });

/* ---------------- KodeKloud days (on the storage server) ---------------- */
const RP = '/usr/src/kodekloudrepos/';
/* make(v, r, O): r(w) = the working copy, O(w) = the shared repository */
const day = (n, title, vals, make) => lab('day-' + n, 'git', n, title, vals, v => { const r = w => repo(w, 'ststor01', RP + v.n), O = w => repo(w, 'ststor01', `/opt/${v.n}.git`), o = make(v, r, O); return { ...o, steps: [login('ststor01'), ...o.steps] }; });
const seed = (w, v, commits) => S.seedRepo(H(w, 'ststor01'), RP + v.n, 'root', commits, `/opt/${v.n}.git`);
const enter = v => [toRoot('ststor01'), st('Go into the repository.', 'Git works on the folder you are in.', `cd ${RP}${v.n}`)];
const on = (r, b) => treeOf(r, r.branches[b]);
const PAGE = w => put(w, 'ststor01', '/tmp/index.html', '<h1>Welcome!</h1>\n');

day(21, 'Create an empty shared repository', [{ d: '/opt/official.git' }, { d: '/opt/cluster.git' }], v => ({
  goal: 'A bare repository has only the history, no working files. It is the shared place where everybody pushes, like GitHub.',
  ticket: ['Install git on the Storage server using yum', `Create a bare repository ${v.d}`],
  setup: w => H(w, 'ststor01').packages.delete('git'),
  steps: [
    st('Install git.', 'The task asks for yum.', 'sudo yum install -y git', w => H(w, 'ststor01').packages.has('git')),
    st('Create the bare repository.', '--bare is what makes it a shared one. By custom the folder name ends in .git. /opt belongs to root, so use sudo.', `sudo git init --bare ${v.d}`, w => (repo(w, 'ststor01', v.d) || {}).bare),
    st('Look inside.', 'You see what is normally hidden inside .git.', `ls ${v.d}`)],
  checks: [ck('git is installed', w => H(w, 'ststor01').packages.has('git')), ck(`${v.d} is a bare repository`, w => (repo(w, 'ststor01', v.d) || {}).bare)],
}));

day(22, 'Clone a repository', [{ n: 'games' }, { n: 'apps' }], (v, r) => ({
  goal: 'Clone means: make my own full copy of a repository, with all its history.',
  ticket: [`Clone /opt/${v.n}.git into /usr/src/kodekloudrepos on the Storage server`, 'Do not change anything in the repository'],
  setup: w => { mkd(w, 'ststor01', '/usr/src/kodekloudrepos'); S.seedRepo(H(w, 'ststor01'), '/tmp/.seed', 'root', [['initial commit', { 'readme.md': '# ' + v.n + '\n' }]], `/opt/${v.n}.git`); },
  steps: [
    st('Go to the folder where the copy must be.', 'Clone creates the new folder inside the folder you are in.', 'cd /usr/src/kodekloudrepos'),
    st('Clone it.', `This folder belongs to root, so use sudo. Git names the new folder ${v.n}.`, `sudo git clone /opt/${v.n}.git`, r),
    st('Check it.', `You must see the folder ${v.n}.`, 'ls')],
  checks: [ck(`The copy is at ${RP}${v.n}`, r), ck('It came from the right place', w => ((r(w) || {}).remotes || {}).origin === `/opt/${v.n}.git`)],
}));

day(24, 'Create a branch', [{ n: 'media', b: 'xfusioncorp_media' }, { n: 'cluster', b: 'xfusioncorp_cluster' }], (v, r) => ({
  goal: 'New features get their own branch, so master stays clean.',
  ticket: [`In ${RP}${v.n}, create a branch ${v.b} from master`, 'Do not change the code'],
  setup: w => seed(w, v, [['initial commit', { 'info.txt': 'hello\n' }], ['feature work', { 'x.txt': 'x\n' }, 'kodekloud_' + v.n]]),
  steps: [...enter(v),
    st('See which branch you are on.', 'Look at the star. You are not on master! That is the trap in this task.', 'git branch'),
    st('Move to master first.', 'A new branch starts from where you are standing. The task says "from master".', 'git checkout master', w => r(w).head === 'master'),
    st('Create the branch.', 'git branch NAME creates it. git checkout -b NAME creates it and moves you there. Both are fine.', `git checkout -b ${v.b}`, w => !!r(w).branches[v.b])],
  checks: [ck(`Branch ${v.b} exists`, w => r(w).branches[v.b]), ck('It starts from master', w => r(w).branches[v.b] && r(w).branches[v.b] === r(w).branches.master)],
}));

day(25, 'Branch, commit, merge, push', [{ n: 'demo', b: 'nautilus' }, { n: 'blog', b: 'devops' }], (v, r, O) => { const f = 'index.html', pushed = w => O(w).branches[v.b] && f in on(O(w), 'master'); return {
  goal: 'This is the full daily git routine in one task.',
  ticket: [`In ${RP}${v.n}, create a branch ${v.b} from master`, 'Copy /tmp/index.html into the repository, add and commit it on the new branch', `Merge ${v.b} into master`, 'Push both branches to origin'],
  setup: w => { seed(w, v, [['initial commit', { 'info.txt': 'hello\n' }]]); PAGE(w); },
  steps: [...enter(v),
    st('Create the branch and move to it.', 'You are on master now, so it starts from master.', `git checkout -b ${v.b}`, w => r(w).head === v.b),
    st('Copy the file here.', 'The dot means "into the folder I am in".', 'cp /tmp/index.html .', w => !!F(w, 'ststor01', `${RP}${v.n}/${f}`)),
    st('Add it.', 'Put it in the box.', 'git add index.html', w => f in r(w).index),
    st('Commit it.', 'Save it on this branch.', 'git commit -m "add index.html"', w => f in on(r(w), v.b)),
    st('Go to master.', 'You must stand on the branch that receives the work.', 'git checkout master', w => r(w).head === 'master'),
    st('Merge.', '"Fast-forward" means master simply moved ahead. No conflict.', `git merge ${v.b}`, w => f in on(r(w), 'master')),
    st('Push both branches.', 'Until now everything is only in your copy. push uploads it. origin is the nickname of the shared repository.', `git push origin master ${v.b}`, pushed)],
  checks: [ck(`index.html is on ${v.b}`, w => r(w).branches[v.b] && f in on(r(w), v.b)), ck('index.html is on master', w => f in on(r(w), 'master')), ck('Both branches are pushed', pushed)],
}; });

day(26, 'Add a second remote', [{ n: 'official', rm: 'dev_official' }, { n: 'story', rm: 'dev_story' }], (v, r) => { const u = `/opt/xfusioncorp_${v.n}.git`, f = 'index.html', N = w => repo(w, 'ststor01', u); return {
  goal: 'A remote is a saved address of another copy. One repository can have many.',
  ticket: [`In ${RP}${v.n}, add a remote ${v.rm} that points to ${u}`, 'Copy /tmp/index.html into the repository and commit it to master', 'Push master to the new remote'],
  setup: w => { seed(w, v, [['initial commit', { 'info.txt': 'hello\n' }]]); S.newRepo(H(w, 'ststor01'), u, 'root', true); PAGE(w); },
  steps: [...enter(v),
    st('See the remotes you have.', '-v shows the addresses.', 'git remote -v'),
    st('Add the new one.', 'First the nickname, then the address.', `git remote add ${v.rm} ${u}`, w => r(w).remotes[v.rm] === u),
    st('Copy the file.', 'The dot means "here".', 'cp /tmp/index.html .', w => !!F(w, 'ststor01', `${RP}${v.n}/${f}`)),
    st('Add it.', 'Into the box.', 'git add index.html', w => f in r(w).index),
    st('Commit it.', 'Save.', 'git commit -m "add index.html"', w => f in on(r(w), 'master')),
    st('Push to the NEW remote.', 'Not origin this time.', `git push ${v.rm} master`, w => !!N(w).branches.master)],
  checks: [ck(`Remote ${v.rm} is correct`, w => r(w).remotes[v.rm] === u), ck('index.html is committed on master', w => f in on(r(w), 'master')), ck('master is pushed to the new remote', w => N(w).branches.master && N(w).branches.master === r(w).branches.master)],
}; });

day(27, 'Undo the last commit safely', [{ n: 'demo', m: 'revert demo' }, { n: 'games', m: 'revert games' }], (v, r) => { const last = w => r(w).commits[tip(r(w))]; return {
  goal: 'revert makes a NEW commit that does the opposite of a bad one. History is not deleted, so it is safe for shared work.',
  ticket: [`In ${RP}${v.n}, revert the latest commit to the one before it`, `The message of the new commit must be: ${v.m}`],
  setup: w => seed(w, v, [['initial commit', { 'info.txt': 'good\n' }], ['add data.txt file', { 'info.txt': 'broken\n' }]]),
  steps: [...enter(v),
    st('Look at the history.', 'HEAD is the newest commit. That is the bad one.', 'git log --oneline'),
    st('Undo it, but do not commit yet.', '--no-commit changes the files back and waits. This way you can write your own message.', 'git revert --no-commit HEAD', w => txt(w, 'ststor01', `${RP}${v.n}/info.txt`) === 'good\n'),
    st('Commit with the message from the task.', 'Copy the message exactly. The checker compares every letter.', `git commit -m "${v.m}"`, w => last(w).msg === v.m),
    st('Look at the history again.', 'Three commits now. The bad one is still in the history, but its change is gone.', 'git log --oneline')],
  checks: [ck('The files are back to the good version', w => last(w).tree['info.txt'] === 'good\n'), ck(`Newest message is "${v.m}"`, w => last(w).msg === v.m), ck('The old history was kept', w => logOf(r(w), tip(r(w))).length === 3)],
}; });

day(28, 'Take just one commit from a branch', [{ n: 'ecommerce', m: 'Update info.txt' }, { n: 'news', m: 'Fix login page' }], (v, r, O) => { const got = R => on(R, 'master')['info.txt'] === 'new\n'; return {
  goal: 'Cherry-pick copies one single commit to your branch, and leaves the unfinished rest behind.',
  ticket: [`${RP}${v.n} has the branches master and feature`, `Bring only the commit "${v.m}" from feature into master`, 'Push master'],
  setup: w => seed(w, v, [['initial commit', { 'info.txt': 'old\n' }], ['Start new page', { 'page.html': 'half done\n' }, 'feature'], [v.m, { 'info.txt': 'new\n' }, 'feature'], ['More work', { 'page.html': 'still not done\n' }, 'feature']]),
  steps: [...enter(v),
    st('Find the commit on the feature branch.', `Look for "${v.m}" and copy the 7 letters and numbers in front of it. That is the ID.`, 'git log feature --oneline', ran(/git log/)),
    st('Go to master.', 'You stand on the branch that receives the commit.', 'git checkout master', w => r(w).head === 'master'),
    st('Take that one commit.', 'Type the ID you found in place of <ID>.', 'git cherry-pick <ID>', w => got(r(w)), { sub: w => ['<ID>', idOf(r(w), v.m)] }),
    st('Push it.', 'Upload master.', 'git push origin master', w => got(O(w)))],
  checks: [ck('master has the wanted change', w => got(r(w))), ck('master does not have the unfinished page', w => got(r(w)) && !('page.html' in on(r(w), 'master'))), ck('master is pushed', w => got(O(w)))],
}; });

day(30, 'Throw away commits with reset', [{ n: 'cluster', m: 'add data.txt file' }, { n: 'media', m: 'add base files' }], (v, r, O) => { const ok = R => R.commits[R.branches.master].msg === v.m; return {
  goal: 'reset --hard moves the branch back and deletes everything after that point. Only use it when the task says the commits may disappear.',
  ticket: [`${RP}${v.n} has test commits. Reset the history so only two commits remain: "initial commit" and "${v.m}"`, 'Push the result'],
  setup: w => seed(w, v, [['initial commit', { 'info.txt': 'a\n' }], [v.m, { 'data.txt': 'data\n' }], ['Test Commit1', { t1: '1\n' }], ['Test Commit2', { t2: '2\n' }], ['Test Commit3', { t3: '3\n' }]]),
  steps: [...enter(v),
    st('Find the commit to keep.', `Copy the ID in front of "${v.m}".`, 'git log --oneline'),
    st('Go back to it.', 'Everything after this commit is deleted from the branch.', 'git reset --hard <ID>', w => ok(r(w)), { sub: w => ['<ID>', idOf(r(w), v.m)] }),
    st('Push with force.', 'The shared copy has more commits than you, so a normal push is refused. -f says "yes, replace it". Dangerous in a team, but the task needs it.', 'git push -f origin master', w => ok(O(w)))],
  checks: [ck('Only two commits remain', w => ok(r(w)) && logOf(r(w), r(w).branches.master).length === 2), ck('The shared repository matches', w => ok(O(w)))],
}; });

day(31, 'Bring back stashed work', [{ n: 'official', i: 1 }, { n: 'apps', i: 0 }], (v, r, O) => { const f = v.i ? 'welcome.txt' : 'extra.txt'; return {
  goal: 'A stash is a drawer. You put unfinished work inside, do something else, and take it out later.',
  ticket: [`${RP}${v.n} has stashed changes. Restore the stash with the ID stash@{${v.i}}`, 'Commit and push it'],
  setup: w => { const q = seed(w, v, [['initial commit', { 'info.txt': 'a\n' }]]), b = { 'info.txt': 'a\n' }; q.stash = ['extra', 'welcome'].map(n => ({ msg: 'WIP on master: ' + n, base: b, tree: { ...b, [n + '.txt']: n + '\n' } })); },
  steps: [...enter(v),
    st('See what is in the drawer.', 'Number 0 is always the newest.', 'git stash list'),
    st('Take the right one out.', 'Put quotes around it, because { } is special for some shells.', `git stash apply "stash@{${v.i}}"`, w => !!F(w, 'ststor01', `${RP}${v.n}/${f}`)),
    st('Add everything.', 'The stash only changed the files. It is not committed yet.', 'git add .', w => f in r(w).index),
    st('Commit.', 'Any message is fine here.', 'git commit -m "restore stash"', w => f in on(r(w), 'master')),
    st('Push.', 'Upload.', 'git push origin master', w => f in on(O(w), 'master'))],
  checks: [ck('The right stash was restored', w => f in on(r(w), 'master')), ck('It is pushed', w => f in on(O(w), 'master'))],
}; });

day(32, 'Rebase a branch', [{ n: 'cluster' }, { n: 'ecommerce' }], (v, r, O) => { const good = R => ancestors(R, R.branches.feature).has(R.branches.master) && logOf(R, R.branches.feature).every(c => c.parents.length < 2); return {
  goal: 'Rebase picks up your branch and puts it on top of the newest master. The history stays one straight line, with no merge commit.',
  ticket: [`In ${RP}${v.n}, rebase the feature branch on master`, 'No data may be lost and there must be no merge commit', 'Push the result'],
  setup: w => seed(w, v, [['initial commit', { 'info.txt': 'a\n' }], ['Add new feature', { 'feature.txt': 'f\n' }, 'feature'], ['Update info.txt', { 'info.txt': 'b\n' }, 'master']]),
  steps: [...enter(v),
    st('Go to the feature branch.', 'You stand on the branch that you want to move.', 'git checkout feature', w => r(w).head === 'feature'),
    st('Rebase it on master.', 'Read it as: put my work on top of master.', 'git rebase master', w => good(r(w))),
    st('Look at the history.', 'Your feature commit is now on top.', 'git log --oneline'),
    st('Push with force.', 'Rebase rewrote the commits, so a normal push is refused.', 'git push -f origin feature', w => good(O(w)))],
  checks: [ck('feature is on top of master', w => good(r(w))), ck('The feature work is still there', w => good(r(w)) && 'feature.txt' in on(r(w), 'feature')), ck('The result is pushed', w => good(O(w)))],
}; });

day(33, 'Fix a merge conflict', [{ n: 'story-blog', a: 'The Lion and the Mouse', b: 'The Frogs and the Ox' }, { n: 'menu', a: 'Tomato soup', b: 'Onion soup' }], (v, _, O) => {
  const d = '/home/natasha/' + v.n, r = w => repo(w, 'ststor01', d), good = `1. ${v.a}\n2. ${v.b}\n`, f = 'index.txt'; return {
  goal: 'A conflict means: two people changed the same lines, and git asks YOU which text is right. It is a question, not an error.',
  ticket: [`Your push from ${d} is rejected. Get the newest version, fix the conflict, and push`, `index.txt must list both lines: "1. ${v.a}" and "2. ${v.b}"`, 'No <<<< ==== >>>> marks may stay in the file'],
  setup: w => { const h = H(w, 'ststor01'), q = S.seedRepo(h, d, 'natasha', [['initial commit', { [f]: 'list\n' }]], `/opt/${v.n}.git`), o = O(w), base = tip(q);
    const add = (R, id, msg, line, who, n) => { R.commits[id] = { id, msg, tree: { [f]: line }, parents: [base], who, date: 'today', n }; R.branches.master = id; };
    add(o, 'b'.repeat(40), 'sarah: add line 1', `1. ${v.a}\n`, 'sarah <sarah@stratos.xfusioncorp.com>', 1); add(q, 'c'.repeat(40), 'max: add line 2', `2. ${v.b}\n`, 'max <max@stratos.xfusioncorp.com>', 2); q.index = { [f]: `2. ${v.b}\n` }; h.fs[`${d}/${f}`].c = `2. ${v.b}\n`; },
  steps: [
    st('Go into the repository.', 'This one is in the home folder.', `cd ${v.n}`),
    st('Try to push.', 'Rejected: somebody else pushed before you. Git protects their work.', 'git push origin master', ran(/git push/, { any: true })),
    st('Get their work.', 'pull = download + merge. Now git finds the conflict.', 'git pull origin master', w => (r(w).conf || []).length > 0 || logOf(r(w), tip(r(w))).length > 3),
    st('Fix the file by hand.', 'Your text is between <<<<<<< and =======. Their text is between ======= and >>>>>>>. Keep both lines, in the right order, and delete the three marker lines. In vi: dd deletes a line.', 'vi index.txt', w => txt(w, 'ststor01', `${d}/${f}`) === good, file(f, good)),
    st('Tell git it is fixed.', 'git add means "this file is OK now".', 'git add index.txt', w => !(r(w).conf || []).length && r(w).index[f] === good),
    st('Finish the merge.', 'This commit joins both lines of work.', 'git commit -m "fix conflict"', w => !r(w).op && treeOf(r(w), tip(r(w)))[f] === good),
    st('Push again.', 'Now it is accepted.', 'git push origin master', w => on(O(w), 'master')[f] === good)],
  checks: [ck('index.txt is correct, without markers', w => treeOf(r(w), tip(r(w)))[f] === good), ck('The shared repository has it', w => on(O(w), 'master')[f] === good)],
}; });

day(34, 'Run something automatically after a push', [{ n: 'official' }, { n: 'news' }], (v, r, O) => { const hp = `/opt/${v.n}.git/hooks/post-update`, f = 'feature.txt'; return {
  goal: 'A hook is a script that git runs by itself when something happens. post-update runs in the shared repository after every push.',
  ticket: [`Merge the feature branch into master in ${RP}${v.n}`, `Create a post-update hook in /opt/${v.n}.git that adds a line to /tmp/release.log`, 'Test it by pushing master', 'Good to know: in KodeKloud the hook must create a release tag with the date of today. Here the script is simpler, so you can learn how hooks work'],
  setup: w => seed(w, v, [['initial commit', { 'info.txt': 'a\n' }], ['Add feature', { [f]: 'f\n' }, 'feature'], ['Update info', { 'info.txt': 'b\n' }, 'master']]),
  steps: [...enter(v),
    st('Merge feature into master.', 'You are already on master. On a real server vi may open and ask for a message: just type :wq.', 'git merge feature', w => f in on(r(w), 'master')),
    st('Create the hook script.', 'It must have exactly this name and be in the hooks folder of the SHARED repository.', `vi ${hp}`, w => /release/.test(txt(w, 'ststor01', hp)), file(hp, '#!/bin/bash\necho "released" >> /tmp/release.log\n')),
    st('Make it executable.', 'Git ignores hooks that cannot be run. This is the usual reason a hook "does nothing".', `chmod +x ${hp}`, w => (F(w, 'ststor01', hp) || {}).m & 0o100),
    st('Push, so the hook runs.', 'The push triggers it.', 'git push origin master', w => f in on(O(w), 'master')),
    st('Check that it ran.', 'The line was written by the hook, not by you.', 'cat /tmp/release.log')],
  checks: [ck('feature is merged and pushed', w => f in on(O(w), 'master')), ck('The hook is executable', w => (F(w, 'ststor01', hp) || {}).m & 0o100), ck('The hook ran', w => txt(w, 'ststor01', '/tmp/release.log'))],
}; });
})(typeof window !== 'undefined' ? window : globalThis);
