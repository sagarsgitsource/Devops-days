(function (root) {
'use strict';
const { S, lab, st, ck, ran, at, file, H, F, txt, mkd, put, W, NM, APPS, login } = typeof module !== 'undefined' ? require('./kit.js') : root.LABKIT;
const HOME = '/home/thor/';

/* ---------------- basics ---------------- */
lab('first-commands', 'linux', 0, 'Your first six commands', [{ f: 'welcome.txt', d: 'notes' }, { f: 'readme.txt', d: 'work' }], v => ({
  goal: 'A terminal is a chat with a computer. You type one line, press Enter, and it answers.',
  ticket: ['Find out who you are and which computer you are on', `Look around and open the folder ${v.d}`, `Read the file ${v.f} inside it`],
  setup: w => { mkd(w, 'jumphost', HOME + v.d, 'thor'); put(w, 'jumphost', `${HOME}${v.d}/${v.f}`, 'Well done! You can move around a Linux server now.\n', 'thor'); },
  steps: [
    st('Ask the computer: who am I?', 'A server has many users. This command tells you which one you are. Click in the black box, type it, and press Enter.', 'whoami'),
    st('Ask: which computer is this?', 'You will soon jump between computers. This is how you check where you are.', 'hostname'),
    st('Ask: which folder am I in?', 'pwd means "print working directory". You are always standing inside one folder.', 'pwd'),
    st('List what is in this folder.', 'ls means "list".', 'ls'),
    st(`Go into the folder ${v.d}.`, 'cd means "change directory". It is like double-clicking a folder. It prints nothing when it works. Look at the prompt: the folder name changed.', 'cd ' + v.d),
    st(`Read the file ${v.f}.`, 'cat prints a whole file on the screen.', 'cat ' + v.f, ran(new RegExp('cat .*' + v.f))),
  ],
  checks: [ck('You checked who you are', ran('whoami')), ck('You checked which computer this is', ran('hostname')), ck(`You read ${v.f}`, ran(new RegExp('cat .*' + v.f)))],
}));

lab('files', 'linux', 0, 'Make, copy and delete files', [{ d: 'project', f: 'hello.txt', b: 'backup.txt' }, { d: 'reports', f: 'today.txt', b: 'copy.txt' }], v => {
  const p = HOME + v.d, copied = w => !!txt(w, 'jumphost', `${p}/${v.b}`).trim(); return {
  goal: 'Everything on Linux is a file, even the settings. If you can handle files, you can handle most tasks.',
  ticket: [`Create a folder ${p}`, `Inside it, create ${v.f} with some text`, `Copy it to ${v.b}`, `Delete ${v.f} but keep ${v.b}`],
  steps: [
    st(`Create a folder called ${v.d}.`, 'mkdir means "make directory".', 'mkdir ' + v.d, w => !!F(w, 'jumphost', p)),
    st('Go into it.', 'Now new files will be created here.', 'cd ' + v.d),
    st('Write text into a new file.', 'echo repeats what you say. The > arrow sends it into a file instead of the screen. Careful: > replaces everything in the file, >> adds to the end.', `echo "my first file" > ${v.f}`, w => !!txt(w, 'jumphost', `${p}/${v.f}`).trim()),
    st('Copy the file.', 'cp means "copy": first the old name, then the new name.', `cp ${v.f} ${v.b}`, copied),
    st('See both files with details.', '-l means "long": it shows the owner, size and date too.', 'ls -l'),
    st('Delete the first one.', 'rm means "remove". There is no recycle bin on a server, so read the line twice before Enter.', 'rm ' + v.f, w => !F(w, 'jumphost', `${p}/${v.f}`)),
  ],
  checks: [ck(`Folder ${v.d} exists`, w => F(w, 'jumphost', p)), ck(`${v.b} has text in it`, copied), ck(`${v.f} is gone`, w => copied(w) && !F(w, 'jumphost', `${p}/${v.f}`))],
}; });

lab('first-ssh', 'linux', 0, 'SSH: log in to another computer', [{ h: 'stapp01' }, { h: 'stapp02' }], v => { const u = W[v.h], f = `/home/${u}/i-was-here.txt`; return {
  goal: 'SSH opens a terminal on a different computer. Almost every KodeKloud task starts this way.',
  ticket: [`From the jump host, log in to ${NM[v.h]} as ${u}`, `Create the file ${f} on that server`, 'Come back to the jump host'],
  steps: [
    st('Check where you are now.', 'In KodeKloud you always start on the jump host. It is the front door: you reach the other servers only through it.', 'hostname'),
    st(`Log in to ${NM[v.h]}.`, `Read it like an address: ssh  WHO @ WHERE. So "${u}@${v.h}" means "I am ${u}, let me into ${v.h}". 1) It asks if you trust this server: type yes. 2) It asks for the password: type ${S.HOSTS[v.h].pw} and press Enter. You will see nothing while typing it, not even stars. That is normal.`, `ssh ${u}@${v.h}`, at(v.h)),
    st('Prove that you moved.', 'The prompt changed too. From now on every command runs on this other server.', 'hostname', ran('hostname', { host: v.h })),
    st('Create a file here.', 'touch makes an empty file. It is created on this server, not on the jump host.', 'touch i-was-here.txt', w => !!F(w, v.h, f)),
    st('Go back to the jump host.', 'exit closes this connection. You must do this before you can log in to the next server.', 'exit', at('jumphost')),
    st('Look for your file here.', 'It is not here. It is on the other server. "I ran it on the wrong server" is the most common mistake in these labs.', 'ls', ran('ls', { host: 'jumphost' })),
  ],
  checks: [ck(`The file is on ${NM[v.h]}`, w => F(w, v.h, f)), ck('You are back on the jump host', at('jumphost'))],
}; });

lab('sudo', 'linux', 0, 'sudo: do something as the admin', [{ h: 'stapp01', d: '/opt/tools' }, { h: 'stapp03', d: '/opt/backup' }], v => ({
  goal: 'Normal users cannot change the system. sudo runs one command as root, the admin user.',
  ticket: [`On ${NM[v.h]}, create the folder ${v.d}`],
  steps: [login(v.h),
    st('Try it without admin rights first.', 'It will fail with "Permission denied". We do this on purpose, so you recognise this message later.', 'mkdir ' + v.d, ran(/^mkdir /, { any: true })),
    st('Do it again with sudo.', `sudo means "do this as the admin". It asks for YOUR password (the one of ${W[v.h]}: ${S.HOSTS[v.h].pw}), and remembers it for a while.`, 'sudo mkdir ' + v.d, w => !!F(w, v.h, v.d)),
    st('Check who owns it.', '-d shows the folder itself. The owner is root, because root created it.', 'ls -ld ' + v.d)],
  checks: [ck(`${v.d} exists on ${NM[v.h]}`, w => F(w, v.h, v.d))],
}));

lab('vi', 'linux', 0, 'vi: edit a file without getting stuck', [{ f: 'server.conf', o: '8080', n: '9090' }, { f: 'app.conf', o: '3000', n: '5000' }], v => { const T = w => txt(w, 'jumphost', HOME + v.f), body = n => `# settings for the app\nname=web\nport=${n}\n`; return {
  goal: 'vi is the text editor you find on every server. It has two modes: one for moving, one for typing. That is the only hard part.',
  ticket: [`In ${HOME}${v.f}, change port=${v.o} to port=${v.n}`],
  setup: w => put(w, 'jumphost', HOME + v.f, body(v.o), 'thor'),
  steps: [
    st('Read the file before you change it.', 'Always look first.', 'cat ' + v.f),
    st(`Open it in vi and change ${v.o} to ${v.n}.`, '1) Move to the number with the arrow keys. 2) Press i. Now you can type, and INSERT shows at the bottom. 3) Fix the number. 4) Press Esc to stop typing. 5) Type :wq and press Enter to save and quit. If you make a mess: Esc, then :q! quits without saving.', 'vi ' + v.f, w => new RegExp(`^port=${v.n}$`, 'm').test(T(w)), file(v.f, body(v.n))),
    st('Check that it was saved.', 'Get used to checking after every change.', 'cat ' + v.f)],
  checks: [ck(`port is ${v.n}`, w => new RegExp(`^port=${v.n}$`, 'm').test(T(w))), ck('Nothing else changed', w => T(w).trim() === body(v.n).trim())],
}; });

lab('services', 'linux', 0, 'Install a program and start it', [{ h: 'stapp01', p: 'httpd', n: 'Apache' }, { h: 'stapp02', p: 'nginx', n: 'nginx' }], v => { const s = w => H(w, v.h).services[v.p] || {}, inst = w => H(w, v.h).packages.has(v.p); return {
  goal: 'A service is a program that runs quietly in the background, like a web server. You install it, start it, and tell it to start again after a reboot.',
  ticket: [`Install ${v.p} on ${NM[v.h]}`, `Start the ${v.p} service`, 'Make it start by itself after a reboot'],
  steps: [login(v.h),
    st(`Install ${v.n}.`, 'yum is the app store of this kind of Linux. -y means "yes to all questions".', `sudo yum install -y ${v.p}`, inst),
    st('Look at its status.', 'It is installed but "inactive (dead)": nobody started it yet.', `sudo systemctl status ${v.p}`, ran(/systemctl status/, { any: true })),
    st('Start it now.', 'start = run it now. After a reboot it would be off again.', `sudo systemctl start ${v.p}`, w => s(w).active),
    st('Make it start on every boot.', 'enable = start it by itself after a reboot. KodeKloud tasks very often want both start and enable.', `sudo systemctl enable ${v.p}`, w => s(w).enabled),
    st('Test the web page.', 'curl opens a web address from the terminal. localhost means "this same computer".', 'curl localhost', ran(/^curl/))],
  checks: [ck(`${v.p} is installed`, inst), ck('The service is running', w => s(w).active), ck('It starts on boot', w => s(w).enabled)],
}; });

/* ---------------- KodeKloud days ---------------- */
lab('day-1', 'linux', 1, 'Create a user who cannot log in', [{ u: 'mark', h: 'stapp01' }, { u: 'siva', h: 'stapp03' }], v => { const ok = w => /(nologin|false)$/.test((H(w, v.h).users[v.u] || {}).shell || ''); return {
  goal: 'Programs such as backup tools need a user account, but no person should ever log in with it.',
  ticket: [`Create a user named ${v.u} with a non-interactive shell on ${NM[v.h]}`],
  steps: [login(v.h),
    st(`Create the user ${v.u} with the "no login" shell.`, 'The shell is the program that opens when somebody logs in. If it is /sbin/nologin, the login is refused. That is all "non-interactive shell" means.', `sudo useradd -s /sbin/nologin ${v.u}`, ok),
    st('Check the user in the list of users.', 'Every user is one line in /etc/passwd. The last part of the line is the shell.', `grep ${v.u} /etc/passwd`),
    st('Try to become that user.', 'It must say "This account is currently not available". That is success here.', `sudo su ${v.u}`, ran(/su (- )?/, { any: true }))],
  checks: [ck(`User ${v.u} exists on ${NM[v.h]}`, w => H(w, v.h).users[v.u]), ck('The shell does not allow login', ok)],
}; });

lab('day-2', 'linux', 2, 'Create a user that expires', [{ u: 'yousuf', h: 'stapp02', d: '2027-03-28' }, { u: 'javed', h: 'stapp01', d: '2027-12-07' }], v => ({
  goal: 'A person joins for a short project. You set the last day now, so nobody has to remember to remove the account.',
  ticket: [`Create a user named ${v.u} on ${NM[v.h]}`, `Set the expiry date to ${v.d}`],
  steps: [login(v.h),
    st('Create the user with an expiry date.', '-e means "expires on". The date is always YEAR-MONTH-DAY.', `sudo useradd -e ${v.d} ${v.u}`, w => (H(w, v.h).users[v.u] || {}).exp === v.d),
    st('Check the date.', 'chage shows the age settings of an account. -l means "list". Look at "Account expires".', `sudo chage -l ${v.u}`)],
  checks: [ck(`User ${v.u} exists on ${NM[v.h]}`, w => H(w, v.h).users[v.u]), ck(`Expiry date is ${v.d}`, w => (H(w, v.h).users[v.u] || {}).exp === v.d)],
}));

lab('day-3', 'linux', 3, 'Stop root from logging in over SSH', [{}, { hash: true }], v => { const C = '/etc/ssh/sshd_config', off = (w, h) => /^PermitRootLogin no/m.test(txt(w, h, C)); return {
  goal: 'Every Linux server has a user called root, so attackers always try that name first. We close that door.',
  ticket: ['Disable direct SSH root login on all app servers (App Server 1, 2 and 3)'],
  setup: w => { if (v.hash) APPS.forEach(h => { const f = F(w, h, C); f.c = f.c.replace('PermitRootLogin yes', '#PermitRootLogin yes'); }); },
  steps: APPS.flatMap((h, i) => [login(h),
    ...(i ? [] : [st('See the setting now.', 'The SSH settings live in this file. grep shows only the lines that contain the word.', `sudo grep PermitRootLogin ${C}`, ran(/grep.*PermitRootLogin/))]),
    st('Change it to no.', i ? 'Same command as before.' : 'sed is find-and-replace for files: s/OLD/NEW/. -i means change the file itself. You can also use sudo vi and edit it by hand. A line that starts with # is switched off, so the # must go too.', `sudo sed -i 's/^#*PermitRootLogin .*/PermitRootLogin no/' ${C}`, w => off(w, h)),
    st('Restart the SSH service.', 'A program reads its settings only when it starts. Without a restart, nothing changes.', 'sudo systemctl restart sshd', w => H(w, h).sshd.root === 'no'),
    st('Go back to the jump host.', i < 2 ? 'One more server done. The task says ALL app servers.' : 'All three are done.', 'exit', at('jumphost'))]),
  checks: APPS.map(h => ck(`${NM[h]}: root login is off and the service was restarted`, w => off(w, h) && H(w, h).sshd.root === 'no')),
}; });

lab('day-4', 'linux', 4, 'Allow everyone to run a script', [{ h: 'stapp01', f: '/tmp/xfusioncorp.sh' }, { h: 'stapp02', f: '/tmp/cleanup.sh' }], v => { const m = (w, b) => ((F(w, v.h, v.f) || {}).m & b) === b; return {
  goal: 'A script is a file with commands inside. Linux refuses to run it until the file has the "x" (execute) permission.',
  ticket: [`On ${NM[v.h]}, make ${v.f} executable`, 'All users must be able to run it'],
  setup: w => put(w, v.h, v.f, '#!/bin/bash\necho "Welcome To KodeKloud"\n', 'root', 0),
  steps: [login(v.h),
    st('Look at the permissions.', 'Read the first column: r = read, w = write, x = run. They come three times: for the owner, the group, and everyone else. Here all are missing (---).', `ls -l ${v.f}`),
    st('Allow reading and running for everyone.', '755 is short for: owner 7 (read 4 + write 2 + run 1), group 5 (4+1), others 5 (4+1). People need r as well as x, because the shell must read the script to run it. The file belongs to root, so use sudo.', `sudo chmod 755 ${v.f}`, w => m(w, 0o555)),
    st('Look again.', 'Now you see -rwxr-xr-x.', `ls -l ${v.f}`),
    st('Run it.', 'You run a script by typing its full path.', v.f)],
  checks: [ck('Everyone can run it (x for all)', w => m(w, 0o111)), ck('Everyone can read it (r for all)', w => m(w, 0o444))],
}; });

lab('day-5', 'linux', 5, 'Install SELinux and switch it off', [{ h: 'stapp02' }, { h: 'stapp01' }], v => { const C = '/etc/selinux/config', pk = w => ['selinux-policy', 'selinux-policy-targeted'].every(p => H(w, v.h).packages.has(p)), off = w => /^SELINUX=disabled\s*$/m.test(txt(w, v.h, C)); return {
  goal: 'SELinux is an extra guard on the server. The team wants it installed but turned off for now, so they can test it later.',
  ticket: [`Install the required SELinux packages on ${NM[v.h]}`, 'Permanently disable SELinux', 'Do not reboot. What the getenforce command says now does not matter'],
  steps: [login(v.h),
    st('Install the packages.', 'The policy packages hold the rules. policycoreutils holds the tools.', 'sudo yum install -y selinux-policy selinux-policy-targeted policycoreutils', pk),
    st('Find the setting.', '^ means "the line starts with". The rest of the file is only comments.', `grep ^SELINUX= ${C}`, ran(/grep.*SELINUX/)),
    st('Set it to disabled.', 'You can do this with vi too. "Permanently" means: in the settings file, because the file is read at every boot.', `sudo sed -i 's/^SELINUX=.*/SELINUX=disabled/' ${C}`, off),
    st('Check it.', 'It must say SELINUX=disabled.', `grep ^SELINUX= ${C}`, ran(/grep.*SELINUX/))],
  checks: [ck('SELinux packages are installed', pk), ck('SELINUX=disabled in the settings file', off)],
}; });

lab('day-6', 'linux', 6, 'Run a command every 5 minutes with cron', [{ line: '*/5 * * * * echo hello > /tmp/cron_text' }, { line: '*/10 * * * * date > /tmp/time_text' }], v => { const ok = (w, h) => (H(w, h).crontabs.root || '').split('\n').some(l => l.trim().replace(/\s+/g, ' ') === v.line), on = (w, h) => (H(w, h).services.crond || {}).active; return {
  goal: 'cron is the alarm clock of Linux. You give it a time and a command, and it runs the command again and again.',
  ticket: ['Install the cronie package on all app servers and start the crond service', `Add this cron job for the root user: ${v.line}`],
  steps: APPS.flatMap((h, i) => [login(h),
    st('Install cron.', 'The package is called cronie. The service inside it is called crond.', 'sudo yum install -y cronie', w => H(w, h).packages.has('cronie')),
    st('Start it, now and after every reboot.', '--now means: enable it and also start it right away.', 'sudo systemctl enable --now crond', w => on(w, h)),
    i ? st("Add the job to root's list.", 'A shortcut: the | sends the line straight into crontab, so you do not need vi. Be careful, this replaces the old list.', `echo "${v.line}" | sudo crontab -`, w => ok(w, h))
      : st("Open root's list of jobs and add the line.", 'With sudo you edit the list of root. Press i, type the line, press Esc, then :wq. The five fields are: minute, hour, day, month, weekday. */5 in the first field means "every 5 minutes", * means "every".', 'sudo crontab -e', w => ok(w, h), file('crontab', v.line + '\n')),
    ...(i ? [] : [st("Read root's list.", '-l means "list".', 'sudo crontab -l')]),
    st('Go back to the jump host.', i < 2 ? 'Now the next server.' : 'All three are done.', 'exit', at('jumphost'))]),
  checks: APPS.map(h => ck(`${NM[h]}: crond is running and root has the job`, w => on(w, h) && ok(w, h))),
}; });

lab('day-7', 'linux', 7, 'SSH without a password', [{ t: 'rsa' }, { t: 'ed25519' }], v => { const pub = `/home/thor/.ssh/id_${v.t}.pub`, ok = (w, h) => { const p = txt(w, 'jumphost', pub).split(' ')[1]; return !!p && txt(w, h, `/home/${W[h]}/.ssh/authorized_keys`).includes(p); }; return {
  goal: 'Scripts cannot type passwords. So we use a key pair: a private key (stays with you) and a public key (a lock you put on each server).',
  ticket: [`Create an SSH key of type ${v.t} for thor on the jump host`, 'thor must be able to log in to all app servers as tony, steve and banner without a password'],
  steps: [
    st('Create the key pair.', 'Press Enter at each question to accept the default. An empty passphrase means scripts can use it. The .pub file is the lock. The other file is the key: never share it.', `ssh-keygen -t ${v.t}`, w => !!F(w, 'jumphost', pub)),
    ...APPS.map(h => st(`Put your lock on ${NM[h]}.`, `This is the last time you need the password (${S.HOSTS[h].pw}). The command adds your public key to the file ~/.ssh/authorized_keys on that server.`, `ssh-copy-id ${W[h]}@${h}`, w => ok(w, h))),
    st('Test it.', 'It must let you in without asking for a password.', 'ssh tony@stapp01', w => { const l = w.log[w.log.length - 1]; return !!l && l.now.viaKey; }),
    st('Come back.', 'Done.', 'exit', at('jumphost'))],
  checks: APPS.map(h => ck(`${W[h]}@${h} opens without a password`, w => ok(w, h))),
}; });
})(typeof window !== 'undefined' ? window : globalThis);
