(function (root) {
'use strict';
const { S, lab, st, ck, ran, file, H, F, txt, mkd, put, W, NM, APPS, TF, tfFind } = typeof module !== 'undefined' ? require('./kit.js') : root.LABKIT;

/* ============================== ANSIBLE ============================== */
const DIR = '/home/thor/ansible';
const INV = hs => hs.map(h => `${h} ansible_user=${W[h]} ansible_ssh_pass=${S.HOSTS[h].pw}`).join('\n') + '\n';
const invOk = (w, p, hs) => { const i = S.parseInv(txt(w, 'jumphost', p)); return hs.every(h => i.H[h] && i.H[h].ansible_user === W[h] && [i.H[h].ansible_ssh_pass, i.H[h].ansible_password, i.H[h].ansible_ssh_password].includes(S.HOSTS[h].pw)); };
const home = (w, d) => { mkd(w, 'jumphost', d); H(w, 'jumphost').fs[d].o = 'thor'; };
const svc = (w, h, p) => { const s = H(w, h).services[p]; return !!s && s.active && s.enabled; };
const INSTALL = p => `    - name: install ${p}
      yum:
        name: ${p}
        state: present
    - name: start ${p}
      service:
        name: ${p}
        state: started
        enabled: yes
`;
const PLAY = (tasks, hosts) => `- hosts: ${hosts || 'all'}\n  become: yes\n  tasks:\n${tasks}`;
const RUN = 'ansible-playbook -i inventory playbook.yml';

lab('day-8', 'ansible', 8, 'Install Ansible with pip3', [{ v: '4.8.0' }, { v: '4.9.0' }], v => ({
  goal: 'Ansible controls many servers from one place. First it must be installed on the jump host.',
  ticket: [`Install ansible version ${v.v} on the jump host using pip3 only`, 'All users on this system must be able to run it'],
  setup: w => { H(w, 'jumphost').noAnsible = true; },
  steps: [st('Install it for everyone.', '== picks an exact version. With sudo it is installed for the whole system. Without sudo only you could run it, and the task would fail.', `sudo pip3 install ansible==${v.v}`, w => H(w, 'jumphost').ansVer === v.v), st('Check it.', 'If you see a version number, it works.', 'ansible --version')],
  checks: [ck(`Version ${v.v} is installed for all users`, w => H(w, 'jumphost').ansVer === v.v)],
}));

lab('ansible-first', 'ansible', 0, 'Talk to three servers at once', [{ d: 'ansible' }, { d: 'servers' }], v => { const d = '/home/thor/' + v.d, f = d + '/inventory'; return {
  goal: 'On Days 3 and 6 you repeated the same work on three servers. Ansible does it for you: you write it once, it goes to all of them over SSH.',
  ticket: [`In ~/${v.d}, write an inventory file with App Server 1, 2 and 3`, 'Ping all of them with Ansible'],
  setup: w => home(w, d),
  steps: [st('Go to the folder.', 'Our working place.', `cd ${v.d}`),
    st('Write the inventory.', 'An inventory is an address book: which servers, which user, which password. One line per server.', 'vi inventory', w => invOk(w, f, APPS), file('inventory', INV(APPS))),
    st('Ping all servers.', '-i = which address book. all = every server in it. -m ping = use the ping module. "pong" means Ansible could log in.', 'ansible all -i inventory -m ping', ran(/ansible all.*ping/)),
    st('Run one command everywhere.', 'One line, three servers. No ssh, no exit.', 'ansible all -i inventory -a "hostname"', ran(/ansible .*-a/))],
  checks: [ck('The inventory has all three servers', w => invOk(w, f, APPS)), ck('All of them answered', w => w.log.some(l => /ansible .*ping/.test(l.line) && l.code === 0 && (l.out.match(/pong/g) || []).length === 3))],
}; });

lab('ansible-playbook', 'ansible', 0, 'Your first playbook', [{ p: 'httpd' }, { p: 'nginx' }], v => ({
  goal: 'A playbook is a to-do list in YAML. Ansible checks each item, and changes only what is not right yet.',
  ticket: [`In ~/ansible, write playbook.yml: install ${v.p} on all servers, then start and enable it`, 'Run it twice and compare'],
  setup: w => { home(w, DIR); put(w, 'jumphost', DIR + '/inventory', INV(APPS), 'thor'); },
  steps: [st('Go to the folder.', 'The inventory is already here.', 'cd ansible'),
    st('Write the playbook.', 'hosts = where. become: yes = use sudo. tasks = the list. Each task has a name (for you) and a module (yum, service, copy...) with its settings.', 'vi playbook.yml', w => /hosts:/.test(txt(w, 'jumphost', DIR + '/playbook.yml')), file('playbook.yml', PLAY(INSTALL(v.p)))),
    st('Run it.', '"changed" means Ansible had to do something. Look at the recap at the end: failed=0 is what you want.', RUN, w => APPS.every(h => svc(w, h, v.p))),
    st('Run it again.', 'Now everything is "ok" and changed=0, because nothing is left to do. This is the big idea of Ansible: safe to run again.', RUN, w => w.log.filter(l => /ansible-playbook/.test(l.line) && l.code === 0).length >= 2)],
  checks: APPS.map(h => ck(`${NM[h]}: ${v.p} is running and enabled`, w => svc(w, h, v.p))),
}));

/* most Ansible days have the same shape: (inventory), playbook, run */
const day = (n, title, vals, make) => lab('day-' + n, 'ansible', n, title, vals, v => { const o = make(v), hs = o.hs || APPS, dir = o.dir || DIR; return {
  goal: o.goal,
  ticket: [...(o.inv === false ? [`The inventory ${dir}/inventory is ready`] : [`Create the inventory ${dir}/inventory with ${hs.length === 1 ? NM[hs[0]] : 'all app servers'}`]), ...o.ticket.map(t => t.replace('PLAYBOOK', dir + '/playbook.yml')), `It is checked with: ${RUN}`],
  setup: w => { home(w, dir); if (o.inv === false) put(w, 'jumphost', dir + '/inventory', INV(hs), 'thor'); if (o.setup) o.setup(w); },
  steps: [st('Go to the folder.', 'All files of this task are here.', `cd ${dir.split('/').pop()}`),
    ...(o.inv === false ? [] : [st('Write the inventory.', 'The address book: server, user, password. Same as in the basics.', 'vi inventory', w => invOk(w, dir + '/inventory', hs), file('inventory', INV(hs)))]), ...(o.pre || []),
    st('Write the playbook.', o.how, 'vi playbook.yml', w => /hosts:/.test(txt(w, 'jumphost', dir + '/playbook.yml')), file('playbook.yml', o.pb)),
    st('Run it.', 'Read the recap: failed=0 and unreachable=0. If something is red, read its "msg".', RUN, w => o.checks.every(c => c.ok(w)))],
  checks: o.checks,
}; });

lab('day-82', 'ansible', 82, 'Write an inventory for one server', [{ h: 'stapp01' }, { h: 'stapp02' }], v => { const d = '/home/thor/playbook', done = w => w.log.some(l => /ansible-playbook/.test(l.line) && l.code === 0 && l.out.includes(v.h)), inv = w => invOk(w, d + '/inventory', [v.h]); return {
  goal: 'The playbook is ready, but Ansible does not know the server yet.',
  ticket: [`Create the inventory ${d}/inventory with ${NM[v.h]}`, `Use the server name ${v.h}`, `It must work with: ${RUN}`],
  setup: w => { home(w, d); put(w, 'jumphost', d + '/playbook.yml', PLAY('    - name: say hello\n      copy:\n        dest: /tmp/hello.txt\n        content: "hello\\n"\n'), 'thor'); },
  steps: [st('Go to the folder.', 'The playbook is here.', 'cd playbook'), st('Write the inventory.', 'Without a user, Ansible would try to log in as thor, and fail.', 'vi inventory', inv, file('inventory', INV([v.h]))), st('Run the playbook.', 'unreachable=0 means the login works.', RUN, done)],
  checks: [ck(`${v.h} is in the inventory with user and password`, inv), ck('The playbook ran without errors', done)],
}; });

day(83, 'Create a file on one server', [{ h: 'stapp03', f: '/tmp/file.txt' }, { h: 'stapp01', f: '/tmp/demo.txt' }], v => ({
  goal: 'The smallest useful playbook: one task.', hs: [v.h],
  ticket: [`Write PLAYBOOK that creates the empty file ${v.f} on ${NM[v.h]}`], how: 'The file module makes files and folders. state: touch creates an empty file.',
  pb: PLAY(`    - name: create the file\n      file:\n        path: ${v.f}\n        state: touch\n`, v.h),
  checks: [ck(`${v.f} exists on ${NM[v.h]}`, w => F(w, v.h, v.f))],
}));

day(84, 'Copy a file to all servers', [{ s: '/usr/src/dba/index.html', d: '/opt/dba' }, { s: '/usr/src/sysops/index.html', d: '/opt/sysops' }], v => ({
  goal: 'Sending the same file to every server by hand is boring. Ansible copies it for you.',
  ticket: [`Write PLAYBOOK that copies ${v.s} from the jump host to ${v.d} on all app servers`],
  setup: w => { put(w, 'jumphost', v.s, '<h1>Hi</h1>\n'); APPS.forEach(h => mkd(w, h, v.d)); },
  how: 'copy: src is on the jump host, dest is on the servers. The / at the end of dest means "into this folder". /opt belongs to root, so become: yes.',
  pb: PLAY(`    - name: copy the page\n      copy:\n        src: ${v.s}\n        dest: ${v.d}/\n`),
  checks: APPS.map(h => ck(`${NM[h]} has the file`, w => txt(w, h, v.d + '/index.html') === '<h1>Hi</h1>\n')),
}));

day(85, 'Files with different owners', [{ f: '/tmp/nfsshare.txt', m: '0644' }, { f: '/opt/webdata.txt', m: '0755' }], v => ({
  goal: 'Same file everywhere, but the owner is different on each server. A variable solves this.', dir: '/home/thor/playbook',
  ticket: [`Write PLAYBOOK that creates a blank file ${v.f} on all app servers, permissions ${v.m}`, 'The owner and group must be tony on server 1, steve on server 2, banner on server 3'],
  how: '{{ ansible_user }} is a variable. Ansible fills in the user from your inventory: tony, steve or banner. Write quotes around {{ }} and around the permissions.',
  pb: PLAY(`    - name: create the file\n      file:\n        path: ${v.f}\n        state: touch\n        mode: "${v.m}"\n        owner: "{{ ansible_user }}"\n        group: "{{ ansible_user }}"\n`),
  checks: APPS.map(h => ck(`${NM[h]}: owner ${W[h]}, permissions ${v.m}`, w => { const f = F(w, h, v.f); return f && f.o === W[h] && f.g === W[h] && (f.m & 0o777) === parseInt(v.m, 8); })),
}));

lab('day-86', 'ansible', 86, 'Ansible without passwords', [{ h: 'stapp01' }, { h: 'stapp03' }], v => { const done = w => w.log.some(l => /ansible .*ping/.test(l.line) && l.out.includes(v.h + ' | SUCCESS')), key = w => F(w, v.h, `/home/${W[v.h]}/.ssh/authorized_keys`); return {
  goal: 'Passwords in a file are not safe. With an SSH key (Day 7) Ansible needs no password.',
  ticket: [`Set up password-less SSH from thor on the jump host to ${NM[v.h]}`, `The inventory ${DIR}/inventory has no password in it`, `ansible ping to ${NM[v.h]} must work`],
  setup: w => { home(w, DIR); put(w, 'jumphost', DIR + '/inventory', APPS.map(h => `${h} ansible_user=${W[h]}`).join('\n') + '\n', 'thor'); },
  steps: [st('Create a key.', 'Press Enter at every question.', 'ssh-keygen -t rsa', w => !!F(w, 'jumphost', '/home/thor/.ssh/id_rsa.pub')), st('Put the lock on the server.', `Password: ${S.HOSTS[v.h].pw}`, `ssh-copy-id ${W[v.h]}@${v.h}`, key), st('Go to the folder.', 'The inventory is here.', 'cd ansible'), st('Ping the server.', 'pong without a password.', `ansible ${v.h} -i inventory -m ping`, done)],
  checks: [ck('The key is on the server', key), ck('Ansible can ping it', done)],
}; });

day(87, 'Install a package everywhere', [{ p: 'wget' }, { p: 'samba' }], v => ({
  goal: 'One task, three servers.', dir: '/home/thor/playbook', ticket: [`Write PLAYBOOK that installs ${v.p} on all app servers with the yum module`],
  how: 'state: present means "make sure it is there". Installing needs root, so become: yes. Forgetting that line is the most common mistake.',
  pb: PLAY(`    - name: install ${v.p}\n      yum:\n        name: ${v.p}\n        state: present\n`),
  checks: APPS.map(h => ck(`${NM[h]} has ${v.p}`, w => H(w, h).packages.has(v.p))),
}));

day(88, 'Web page with blockinfile', [{ m: '0644' }, { m: '0755' }], v => ({
  goal: 'blockinfile writes a block of text into a file and remembers where it is, so it can update it later.', inv: false,
  ticket: ['Install httpd on all app servers, and start and enable it', 'With blockinfile, add the lines "Welcome to XfusionCorp!", "This is Nautilus sample file, created using Ansible!" and "Please do not modify this file manually!" to /var/www/html/index.html (create the file)', `Owner and group apache, permissions ${v.m}`],
  setup: w => APPS.forEach(h => { H(w, h).users.apache = { uid: 48, gid: 48, home: '/usr/share/httpd', shell: '/sbin/nologin', pw: null, comment: 'Apache', exp: null }; H(w, h).groups.apache = { gid: 48, m: [] }; }),
  how: 'Three tasks, in order: install, start, write. The | means "keep the line breaks". create: yes makes the file if it is not there.',
  pb: PLAY(INSTALL('httpd') + `    - name: write the page
      blockinfile:
        path: /var/www/html/index.html
        create: yes
        owner: apache
        group: apache
        mode: "${v.m}"
        block: |
          Welcome to XfusionCorp!

          This is Nautilus sample file, created using Ansible!

          Please do not modify this file manually!
`),
  checks: APPS.map(h => ck(`${NM[h]}: page, owner and service are right`, w => { const f = F(w, h, '/var/www/html/index.html'); return f && /BEGIN ANSIBLE[\s\S]*Welcome to XfusionCorp[\s\S]*Nautilus sample[\s\S]*do not modify/.test(f.c) && f.o === 'apache' && (f.m & 0o777) === parseInt(v.m, 8) && svc(w, h, 'httpd'); })),
}));

day(89, 'Install and start a service', [{ p: 'vsftpd' }, { p: 'httpd' }], v => ({
  goal: 'Install + start + enable: the most common pattern in Ansible.', inv: false, ticket: [`Write PLAYBOOK that installs ${v.p} on all app servers`, `It must also start and enable the service ${v.p}`],
  how: 'Two tasks. The yum module installs, the service module starts.', pb: PLAY(INSTALL(v.p)), checks: APPS.map(h => ck(`${NM[h]}: ${v.p} is running and enabled`, w => svc(w, h, v.p))),
}));

const SAMPLE = 'This is a Nautilus sample file, created using Ansible!';
day(91, 'Add a line at the top of a file', [{ l: 'Welcome to xFusionCorp Industries!' }, { l: 'Welcome to Nautilus Group!' }], v => ({
  goal: 'lineinfile makes sure that one line is in a file.', inv: false,
  ticket: ['Install httpd on all app servers and start it', `Create /var/www/html/index.html with: ${SAMPLE}`, `With lineinfile, add at the top of the file: ${v.l}`],
  how: 'copy with content writes the first text. insertbefore: BOF puts the line at the Beginning Of the File.',
  pb: PLAY(INSTALL('httpd') + `    - name: write the page
      copy:
        dest: /var/www/html/index.html
        content: "${SAMPLE}\\n"
        force: no
    - name: add the first line
      lineinfile:
        path: /var/www/html/index.html
        line: "${v.l}"
        insertbefore: BOF
`),
  checks: APPS.map(h => ck(`${NM[h]}: both lines, in the right order`, w => txt(w, h, '/var/www/html/index.html').trim() === v.l + '\n' + SAMPLE && svc(w, h, 'httpd'))),
}));

day(92, 'Templates: files with blanks to fill in', [{ h: 'stapp01' }, { h: 'stapp02' }], v => ({
  goal: 'A template is a file with gaps. Ansible fills the gaps with the right value for each server.', inv: false,
  ticket: [`Create the template ${DIR}/index.html.j2 with this line, where <server> is filled in by Ansible: This file was created using Ansible on <server>`, `Put it on ${NM[v.h]} as /tmp/index.html, permissions 0644, owner ${W[v.h]}`],
  pre: [st('Write the template.', '{{ inventory_hostname }} is replaced with the name of the server. .j2 means Jinja2, the name of this fill-in language.', 'vi index.html.j2', w => /inventory_hostname/.test(txt(w, 'jumphost', DIR + '/index.html.j2')), file('index.html.j2', 'This file was created using Ansible on {{ inventory_hostname }}\n'))],
  how: 'The template module is like copy, but it fills the gaps first.',
  pb: PLAY('    - name: fill in the template\n      template:\n        src: index.html.j2\n        dest: /tmp/index.html\n        mode: "0644"\n        owner: "{{ ansible_user }}"\n        group: "{{ ansible_user }}"\n', v.h),
  checks: [ck('The gap is filled with the server name', w => txt(w, v.h, '/tmp/index.html').trim() === `This file was created using Ansible on ${v.h}`), ck('The owner is right', w => (F(w, v.h, '/tmp/index.html') || {}).o === W[v.h])],
}));

const FS = ['blog.txt', 'story.txt', 'media.txt'];
day(93, 'Do different things on different servers', [{ d: '/opt/itadmin' }, { d: '/opt/dba' }], v => ({
  goal: 'when means "only if". One playbook, but each server gets its own file.', inv: false,
  ticket: [`Copy /usr/src/itadmin/blog.txt to App Server 1, story.txt to App Server 2, media.txt to App Server 3, into ${v.d}`, 'Owner and group: the sudo user of each server. Permissions 0644', 'Use hosts: all and the when condition'],
  setup: w => { FS.forEach(f => put(w, 'jumphost', '/usr/src/itadmin/' + f, f + '\n')); APPS.forEach(h => mkd(w, h, v.d)); },
  how: 'when compares two things with ==. The server name needs quotes. Servers that do not match show "skipping", and that is correct.',
  pb: PLAY(FS.map((f, i) => `    - name: copy ${f}
      copy:
        src: /usr/src/itadmin/${f}
        dest: ${v.d}/${f}
        owner: ${W[APPS[i]]}
        group: ${W[APPS[i]]}
        mode: "0644"
      when: inventory_hostname == "${APPS[i]}"
`).join('')),
  checks: APPS.map((h, i) => ck(`${NM[h]} has only ${FS[i]}, owned by ${W[h]}`, w => { const f = F(w, h, `${v.d}/${FS[i]}`); return f && f.o === W[h] && FS.every((g, j) => j === i || !F(w, h, `${v.d}/${g}`)); })),
}));

/* ============================== TERRAFORM ============================== */
const MAIN = TF + '/main.tf', T = w => txt(w, 'iac-server', MAIN), inited = w => (w.tf[TF] || {}).init;
const cdStep = st('Go to the working folder.', 'Terraform reads all .tf files in the folder you are in. In KodeKloud: right-click the folder in VS Code and choose "Open in Integrated Terminal".', 'cd terraform');
const initStep = st('Prepare the folder.', 'init downloads the plugins it needs. You do it once per folder.', 'terraform init', inited);
const tlab = (id, n, title, vals, make) => lab(id, 'terraform', n, title, vals, v => { const o = make(v); return { start: 'iac-server', setup: w => { mkd(w, 'iac-server', TF); H(w, 'iac-server').fs[TF].o = 'bob'; }, ...o, steps: o.steps || [cdStep,
  st('Write main.tf.', o.how, 'vi main.tf', w => /resource/.test(T(w)), file('main.tf', o.tf)), initStep,
  st('Look before you change.', 'plan shows what would happen. + means "will be created". Nothing is changed yet.', 'terraform plan'),
  st('Make it real.', 'It shows the plan again and asks. Type the full word: yes', 'terraform apply', w => o.checks.every(c => c.ok(w)))] }; });
const named = (w, type, n, f) => tfFind(w, type, r => (r.tags || {}).Name === n && (!f || f(r)));

tlab('tf-first', 0, 'Your first Terraform file', [{ f: 'hello.txt', t: 'Hello Terraform' }, { f: 'team.txt', t: 'We are DevOps' }], v => { const p = `${TF}/${v.f}`, body = t => `resource "local_file" "note" {\n  filename = "${v.f}"\n  content  = "${t}"\n}\n`, now = w => txt(w, 'iac-server', p).trim(); return {
  goal: 'With Terraform you write down what you want to have, and Terraform builds it. We start with a simple text file. Later the same four commands build servers in the cloud.',
  ticket: [`In ~/terraform, write main.tf that creates the file ${v.f} with the text: ${v.t}`, 'Apply it', 'Change the text to "changed" and apply again'],
  steps: [cdStep,
    st('Write main.tf.', 'resource "TYPE" "NICKNAME" { settings }. The type says what to build. The nickname is only for you.', 'vi main.tf', w => /local_file/.test(T(w)), file('main.tf', body(v.t))), initStep,
    st('See the plan.', '+ means create. Nothing happens yet.', 'terraform plan'),
    st('Build it.', 'Type yes when it asks.', 'terraform apply', w => !!now(w)),
    st('Check the result.', 'Terraform made this file.', `cat ${v.f}`),
    st('Change the text in main.tf to "changed".', 'You do not touch the real file. You change the description.', 'vi main.tf', w => /"changed"/.test(T(w)), file('main.tf', body('changed'))),
    st('Apply again.', 'Terraform compares what you want with what exists, and changes only the difference.', 'terraform apply', w => now(w) === 'changed')],
  checks: [ck(`${v.f} was built by Terraform`, w => tfFind(w, 'local_file', r => r.filename.endsWith(v.f))), ck('The new text is applied', w => now(w) === 'changed')],
}; });

tlab('tf-link', 0, 'Connect two things, then clean up', [{ n: 'practice', c: '10.0.0.0/16', s: '10.0.1.0/24' }, { n: 'trial', c: '172.20.0.0/16', s: '172.20.5.0/24' }], v => { const gone = w => ran(/terraform destroy/)(w) && !tfFind(w, 'aws_vpc', () => true); return {
  goal: 'A VPC is your private area in the AWS cloud. A subnet is one room in it. The room must know which area it belongs to.',
  ticket: [`Create a VPC (${v.c}) and a subnet (${v.s}) inside it`, 'Then destroy everything'],
  steps: [cdStep,
    st('Write main.tf.', 'aws_vpc.main.id means: the id of the VPC called "main" in this file. No quotes, because it is a link and not text.', 'vi main.tf', w => /aws_vpc\.\w+\.id/.test(T(w)), file('main.tf', `resource "aws_vpc" "main" {
  cidr_block = "${v.c}"
  tags = {
    Name = "${v.n}-vpc"
  }
}

resource "aws_subnet" "room" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "${v.s}"
}
`)), initStep,
    st('Build it.', 'Type yes. The VPC is made first, because the subnet needs it.', 'terraform apply', w => tfFind(w, 'aws_subnet', () => true)),
    st('List what Terraform manages.', 'This list is called the state. It is the memory of Terraform.', 'terraform state list'),
    st('Remove everything.', 'In the real cloud things cost money, so cleaning up matters. Type yes.', 'terraform destroy', gone)],
  checks: [ck('You built a VPC with a subnet', w => w.log.some(l => /terraform apply/.test(l.line) && /[2-9] added/.test(l.out))), ck('Everything is destroyed', gone)],
}; });

tlab('day-94', 94, 'Create a VPC', [{ n: 'devops-vpc' }, { n: 'xfusion-vpc' }], v => ({
  goal: 'A VPC is your own private network in the AWS cloud. Everything else goes inside it.',
  ticket: [`Create a VPC named ${v.n} in us-east-1 with any IPv4 CIDR block`, `Use only main.tf in ${TF}`], how: 'In AWS the name of a thing is a tag called Name, with a capital N. CIDR is the range of addresses.',
  tf: `resource "aws_vpc" "main" {\n  cidr_block = "10.0.0.0/16"\n  tags = {\n    Name = "${v.n}"\n  }\n}\n`,
  checks: [ck(`VPC ${v.n} exists`, w => named(w, 'aws_vpc', v.n, r => r.cidr_block))],
}));

const DEFAULT_VPC = 'data "aws_vpc" "default" {\n  default = true\n}\n\n', DESC = 'Security group for Nautilus App Servers';
tlab('day-95', 95, 'Create a security group', [{ n: 'xfusion-sg' }, { n: 'datacenter-sg' }], v => ({
  goal: 'A security group is a guard at the door. It lists who may come in, and through which port.',
  ticket: [`In the default VPC, create a security group ${v.n}`, `Description: ${DESC}`, 'Allow HTTP (port 80) and SSH (port 22) from 0.0.0.0/0'],
  how: 'data reads something that already exists (the default VPC). ingress means traffic coming in. 0.0.0.0/0 means "from everywhere".',
  tf: DEFAULT_VPC + `resource "aws_security_group" "sg" {
  name        = "${v.n}"
  description = "${DESC}"
  vpc_id      = data.aws_vpc.default.id
${[80, 22].map(p => `
  ingress {
    from_port   = ${p}
    to_port     = ${p}
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
`).join('')}}
`,
  checks: [ck(`Security group ${v.n} with the right description`, w => tfFind(w, 'aws_security_group', r => r.name === v.n && r.description === DESC)), ck('Ports 80 and 22 are open', w => tfFind(w, 'aws_security_group', r => [80, 22].every(p => (r.ingress || []).some(i => i.from_port === p && i.to_port === p && (i.cidr_blocks || []).includes('0.0.0.0/0')))))],
}));

tlab('day-96', 96, 'Create a server in the cloud', [{ n: 'datacenter-ec2', k: 'datacenter-kp' }, { n: 'nautilus-ec2', k: 'nautilus-kp' }], v => ({
  goal: 'EC2 is a server that you rent from AWS. You need an image (AMI), a size, and a key to log in.',
  ticket: [`Create an EC2 instance named ${v.n}`, 'AMI ami-0c101f26f147fa7fd, type t2.micro', `Create an RSA key pair named ${v.k} and use it`, 'Attach the default security group'],
  how: 'Four parts linked together: make a key, register it in AWS, find the default security group, create the server. An AMI is like a Docker image, but for a whole server.',
  tf: `resource "tls_private_key" "key" {
  algorithm = "RSA"
  rsa_bits  = 4096
}

resource "aws_key_pair" "kp" {
  key_name   = "${v.k}"
  public_key = tls_private_key.key.public_key_openssh
}

data "aws_security_group" "default" {
  name = "default"
}

resource "aws_instance" "server" {
  ami                    = "ami-0c101f26f147fa7fd"
  instance_type          = "t2.micro"
  key_name               = aws_key_pair.kp.key_name
  vpc_security_group_ids = [data.aws_security_group.default.id]
  tags = {
    Name = "${v.n}"
  }
}
`,
  checks: [ck(`Key pair ${v.k} exists`, w => tfFind(w, 'aws_key_pair', r => r.key_name === v.k)), ck(`Server ${v.n} with the right AMI, size and key`, w => named(w, 'aws_instance', v.n, r => r.ami === 'ami-0c101f26f147fa7fd' && r.instance_type === 't2.micro' && r.key_name === v.k))],
}));

tlab('day-97', 97, 'Create an IAM policy', [{ n: 'iampolicy_kareem' }, { n: 'iampolicy_rose' }], v => ({
  goal: 'IAM decides who may do what in AWS. A policy is a list of permissions.',
  ticket: [`Create an IAM policy named ${v.n} in us-east-1`, 'It must allow read-only access to EC2: see instances, AMIs and snapshots'],
  how: 'Effect = allow or deny. Action = what. Resource = on which things ("*" = all). ec2:Describe* means every action that only looks. jsonencode turns it into JSON for you.',
  tf: `resource "aws_iam_policy" "policy" {
  name = "${v.n}"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ec2:Describe*"]
        Resource = "*"
      }
    ]
  })
}
`,
  checks: [ck(`Policy ${v.n} exists`, w => tfFind(w, 'aws_iam_policy', r => r.name === v.n)), ck('It allows only reading EC2', w => tfFind(w, 'aws_iam_policy', r => { try { return [].concat(JSON.parse(r.policy).Statement).every(q => q.Effect === 'Allow' && [].concat(q.Action).every(a => /^ec2:(Describe|Get)/.test(a))); } catch (e) { return false; } }))],
}));

tlab('day-98', 98, 'A server in a private network', [{ k: 'devops' }, { k: 'nautilus' }], v => ({
  goal: 'Some servers, like databases, must never be reachable from the internet. They live in a private subnet.',
  ticket: [`VPC ${v.k}-priv-vpc with 10.0.0.0/16`, `Subnet ${v.k}-priv-subnet with 10.0.1.0/24, no automatic public IP`, `EC2 instance ${v.k}-priv-ec2, type t2.micro, in that subnet`, 'Its security group allows access only from inside the VPC', 'Good to know: KodeKloud also asks for variables.tf and outputs.tf. Here main.tf is enough to learn the links'],
  how: 'Follow the links: subnet to VPC, security group to VPC, server to subnet and security group. map_public_ip_on_launch = false keeps it private.',
  tf: `resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  tags = {
    Name = "${v.k}-priv-vpc"
  }
}

resource "aws_subnet" "private" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  map_public_ip_on_launch = false
  tags = {
    Name = "${v.k}-priv-subnet"
  }
}

resource "aws_security_group" "inside" {
  name   = "${v.k}-priv-sg"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["10.0.0.0/16"]
  }
}

resource "aws_instance" "server" {
  ami                    = "ami-0c101f26f147fa7fd"
  instance_type          = "t2.micro"
  subnet_id              = aws_subnet.private.id
  vpc_security_group_ids = [aws_security_group.inside.id]
  tags = {
    Name = "${v.k}-priv-ec2"
  }
}
`,
  checks: [ck('VPC and private subnet are right', w => named(w, 'aws_vpc', v.k + '-priv-vpc', r => r.cidr_block === '10.0.0.0/16') && named(w, 'aws_subnet', v.k + '-priv-subnet', r => r.cidr_block === '10.0.1.0/24' && r.map_public_ip_on_launch !== true)), ck('Only the VPC may connect', w => tfFind(w, 'aws_security_group', r => (r.ingress || []).length > 0 && r.ingress.every(i => (i.cidr_blocks || []).join() === '10.0.0.0/16'))), ck('The server is in the subnet', w => named(w, 'aws_instance', v.k + '-priv-ec2', r => /^subnet-/.test(r.subnet_id || '')))],
}));

tlab('day-99', 99, 'Give a role access to a database table', [{ k: 'datacenter' }, { k: 'xfusion' }], v => ({
  goal: 'A role is a hat with permissions. A server that wears the hat may read the table. We make the table, the hat and the permissions, and sew them together.',
  ticket: [`DynamoDB table ${v.k}-table with minimal settings`, `IAM role ${v.k}-role`, `IAM policy ${v.k}-readonly-policy: GetItem, Scan and Query on this table only`, 'Attach the policy to the role'],
  how: 'Four resources: table, role, policy, attachment. The attachment is the needle and thread: it only holds two links. The ARN is the full address of a thing in AWS.',
  tf: `resource "aws_dynamodb_table" "table" {
  name         = "${v.k}-table"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"
  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_iam_role" "role" {
  name = "${v.k}-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
}

resource "aws_iam_policy" "read" {
  name = "${v.k}-readonly-policy"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:GetItem", "dynamodb:Scan", "dynamodb:Query"]
      Resource = aws_dynamodb_table.table.arn
    }]
  })
}

resource "aws_iam_role_policy_attachment" "attach" {
  role       = aws_iam_role.role.name
  policy_arn = aws_iam_policy.read.arn
}
`,
  checks: [ck('Table, role and policy exist', w => tfFind(w, 'aws_dynamodb_table', r => r.name === v.k + '-table') && tfFind(w, 'aws_iam_role', r => r.name === v.k + '-role') && tfFind(w, 'aws_iam_policy', r => r.name === v.k + '-readonly-policy')), ck('The policy only reads', w => tfFind(w, 'aws_iam_policy', r => ['GetItem', 'Scan', 'Query'].every(a => r.policy.includes(a)) && !/Put|Delete|Update|dynamodb:\*/.test(r.policy))), ck('The policy is attached to the role', w => tfFind(w, 'aws_iam_role_policy_attachment', r => r.role === v.k + '-role' && /^arn:/.test(r.policy_arn)))],
}));

tlab('day-100', 100, 'Alarm when a server works too hard', [{ k: 'nautilus', t: 90 }, { k: 'devops', t: 80 }], v => { const al = (w, f) => tfFind(w, 'aws_cloudwatch_metric_alarm', r => r.alarm_name === v.k + '-alarm' && f(r)); return {
  goal: 'The last day. CloudWatch watches your server and sends a message when something is wrong.',
  ticket: [`EC2 instance ${v.k}-ec2 with the Ubuntu AMI ami-0c02fb55956c7d316, type t2.micro`, `CloudWatch alarm ${v.k}-alarm: CPUUtilization, Average, at or above ${v.t}% for 1 period of 5 minutes`, `Send it to the SNS topic ${v.k}-sns-topic`],
  how: 'Read the alarm like a sentence: if the average CPU is greater or equal to the threshold for 1 period of 300 seconds, tell the topic.',
  tf: `resource "aws_sns_topic" "topic" {
  name = "${v.k}-sns-topic"
}

resource "aws_instance" "server" {
  ami           = "ami-0c02fb55956c7d316"
  instance_type = "t2.micro"
  tags = {
    Name = "${v.k}-ec2"
  }
}

resource "aws_cloudwatch_metric_alarm" "cpu" {
  alarm_name          = "${v.k}-alarm"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = ${v.t}
  alarm_actions       = [aws_sns_topic.topic.arn]
  dimensions = {
    InstanceId = aws_instance.server.id
  }
}
`,
  checks: [ck(`Server ${v.k}-ec2 exists`, w => named(w, 'aws_instance', v.k + '-ec2')), ck('The alarm has the right rule', w => al(w, r => r.threshold === v.t && r.period === 300 && r.statistic === 'Average' && r.metric_name === 'CPUUtilization' && /GreaterThanOrEqual/.test(r.comparison_operator))), ck('It watches the server and tells the topic', w => al(w, r => /^i-/.test((r.dimensions || {}).InstanceId || '') && /^arn:/.test((r.alarm_actions || [])[0] || '')))],
}; });
})(typeof window !== 'undefined' ? window : globalThis);
