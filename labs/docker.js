(function (root) {
'use strict';
const { S, lab, st, ck, ran, at, file, H, F, txt, mkd, put, NM, login, D, con, img } = typeof module !== 'undefined' ? require('./kit.js') : root.LABKIT;
const up = (w, h, n) => { const c = con(w, h, n); return !!c && c.up; };
const port = (w, h, n, p) => up(w, h, n) && con(w, h, n).ports.includes(p);
const listImages = st('Check it.', 'Your image is in the list.', 'sudo docker images', ran(/docker (images|image ls)/));
const listRunning = st('Check it.', 'STATUS must say "Up".', 'sudo docker ps', ran(/docker (ps|container ls)/));

/* ---------------- basics ---------------- */
lab('docker-first', 'docker', 0, 'Run your first container', [{ n: 'web', p: '8080' }, { n: 'site', p: '9000' }], v => { const h = 'stapp01', gone = w => ran(/docker run/)(w) && !con(w, h, v.n); return {
  goal: 'An image is a packed lunch box: the app plus everything it needs. A container is that box opened and running.',
  ticket: [`On App Server 1, run an nginx container named ${v.n}`, `It must answer on port ${v.p}`, 'Then stop it and remove it'],
  steps: [login(h),
    st('Run a container.', `Read it slowly: run = start a new one. -d = in the background. --name = your nickname for it. -p ${v.p}:80 = door ${v.p} of the server leads to door 80 of the container. nginx = the image to use.`, `sudo docker run -d --name ${v.n} -p ${v.p}:80 nginx`, w => up(w, h, v.n)),
    st('See running containers.', 'ps shows what is running now.', 'sudo docker ps', ran(/docker (ps|container ls)/)),
    st('Open its web page.', 'You knock on the server, and the container answers.', `curl localhost:${v.p}`, ran(new RegExp('^curl.*' + v.p))),
    st('Stop it.', 'It is stopped, but still there.', `sudo docker stop ${v.n}`, w => !up(w, h, v.n)),
    st('See stopped ones too.', '-a means "all". Without -a it looks like the container vanished.', 'sudo docker ps -a', ran(/docker (ps|container ls).* -a/)),
    st('Remove it.', 'Now it is really gone. The image stays, so the next start is fast.', `sudo docker rm ${v.n}`, gone)],
  checks: [ck('You ran it on the right port', ran(new RegExp(`docker run.*${v.p}:80`))), ck('The nginx image is on the server', w => img(w, h, 'nginx')), ck('The container is removed', gone)],
}; });

lab('docker-inside', 'docker', 0, 'Look inside a container', [{ n: 'web', t: 'Hello from Docker' }, { n: 'shop', t: 'Open now' }], v => { const h = 'stapp01', P = '/usr/share/nginx/html/index.html', ok = w => { const c = con(w, h, v.n); return !!c && txt(w, c.id, P).includes(v.t); }; return {
  goal: 'A container is like a tiny separate computer. You can step inside, look around, and step out again.',
  ticket: [`An nginx container named ${v.n} runs on App Server 1, on port 8080`, `Change its index.html to say: ${v.t}`],
  running: [[h, `docker run -d --name ${v.n} -p 8080:80 nginx`]],
  steps: [login(h),
    st('Step inside.', 'exec = run something in a container that is already running. -it = keep it open so I can type. bash = the program to run: a shell.', `sudo docker exec -it ${v.n} bash`, w => at((con(w, h, v.n) || {}).id)(w)),
    st('Look at the web page file.', 'This path exists only inside the container.', `cat ${P}`),
    st('Replace the text.', 'The same echo and > that you know already.', `echo "${v.t}" > ${P}`, ok),
    st('Step out.', 'The container keeps running.', 'exit', at(h)),
    st('Check it from outside.', 'You see your new text.', 'curl localhost:8080', ran(/^curl/, { host: h }))],
  checks: [ck('The page has the new text', ok), ck('The container is still running', w => ok(w) && up(w, h, v.n))],
}; });

lab('docker-build', 'docker', 0, 'Build your own image', [{ n: 'mysite', t: 'My own image' }, { n: 'cafe', t: 'Coffee menu' }], v => { const h = 'stapp01', d = '/home/tony/app', T = w => txt(w, h, d + '/Dockerfile'), i = v.n + ':v1', runs = w => D(w, h).cs.some(c => c.up && c.image === i && c.ports.includes('8080:80')); return {
  goal: 'A Dockerfile is a recipe. docker build follows the recipe and makes an image.',
  ticket: ['On App Server 1, write /home/tony/app/Dockerfile: start from nginx and copy index.html into it', `Build it as ${i}`, 'Run it on port 8080'],
  setup: w => put(w, h, d + '/index.html', `<h1>${v.t}</h1>\n`, 'tony'),
  steps: [login(h),
    st('Go to the app folder.', 'index.html is already here.', 'cd app'),
    st('Write the recipe.', 'FROM = the box you start with. COPY = put my file into the box. The D of Dockerfile must be a capital letter.', 'vi Dockerfile', w => /^FROM\s+nginx/im.test(T(w)) && /^COPY/im.test(T(w)), file('Dockerfile', 'FROM nginx\nCOPY index.html /usr/share/nginx/html/\n')),
    st('Build the image.', '-t gives it a name and a version (tag). The dot at the end means "the recipe is in this folder". People forget the dot all the time.', `sudo docker build -t ${i} .`, w => !!img(w, h, i)),
    st('Run it.', 'Now you run your own image.', `sudo docker run -d -p 8080:80 ${i}`, runs),
    st('Test it.', 'It shows your page.', 'curl localhost:8080', ran(/^curl/))],
  checks: [ck(`Image ${i} exists`, w => img(w, h, i)), ck('Your page is inside the image', w => Object.entries((img(w, h, i) || {}).fs || {}).some(([p, f]) => /html\/index\.html$/.test(p) && f.c.includes(v.t))), ck('A container runs from it on 8080', runs)],
}; });

/* ---------------- KodeKloud days ---------------- */
lab('day-35', 'docker', 35, 'Install Docker', [{ h: 'stapp01' }, { h: 'stapp03' }], v => { const pk = w => ['docker-ce', 'docker-compose-plugin'].every(p => H(w, v.h).packages.has(p)), on = w => (H(w, v.h).services.docker || {}).active; return {
  goal: 'Before you can run containers, the server needs Docker itself.',
  ticket: [`Install docker-ce and docker compose on ${NM[v.h]}`, 'Start the docker service'],
  setup: w => { H(w, v.h).noDocker = true; },
  steps: [login(v.h),
    st('Install the helper for package sources.', 'It gives you the yum-config-manager command.', 'sudo yum install -y yum-utils', w => H(w, v.h).packages.has('yum-utils')),
    st("Add Docker's own package source.", 'Docker is not in the normal app store, so we add a new shop to the list.', 'sudo yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo', w => !!H(w, v.h).dockerRepo),
    st('Install Docker and Compose.', 'docker-ce is the engine. The compose plugin runs many containers together.', 'sudo yum install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin', pk),
    st('Start it.', 'Start now, and at every boot.', 'sudo systemctl enable --now docker', on),
    st('Check it.', 'Shows the version.', 'docker --version')],
  checks: [ck('docker-ce and compose are installed', pk), ck('The docker service is running', on)],
}; });

lab('day-36', 'docker', 36, 'Run an nginx container', [{ h: 'stapp01', n: 'nginx_1', i: 'nginx:alpine' }, { h: 'stapp02', n: 'web_2', i: 'httpd:alpine' }], v => ({
  goal: 'The simplest Docker task: one container, the right name, the right image.',
  ticket: [`On ${NM[v.h]}, create a container named ${v.n} using the image ${v.i}`, 'It must be running'],
  steps: [login(v.h), st('Run it.', 'The part after : is the tag, the version of the image. alpine is a very small version. -d keeps it running in the background.', `sudo docker run -d --name ${v.n} ${v.i}`, w => up(w, v.h, v.n)), listRunning],
  checks: [ck(`${v.n} is running`, w => up(w, v.h, v.n)), ck(`It uses ${v.i}`, w => (con(w, v.h, v.n) || {}).image === v.i)],
}));

lab('day-37', 'docker', 37, 'Copy a file into a container', [{ f: 'nautilus.txt.gpg', p: '/home' }, { f: 'secret.txt.gpg', p: '/opt' }], v => { const h = 'stapp01', n = 'ubuntu_latest', X = 'x8#encrypted#\n', ok = w => txt(w, con(w, h, n).id, `${v.p}/${v.f}`) === X; return {
  goal: 'docker cp moves files between the server and a container, in both directions.',
  ticket: [`On App Server 1, a container named ${n} is running`, `Copy /tmp/${v.f} from the server to ${v.p}/ in the container`, 'Do not change the file'],
  setup: w => put(w, h, '/tmp/' + v.f, X), running: [[h, `docker run -dit --name ${n} ubuntu`]],
  steps: [login(h), st('Check the container.', 'Find its name in the last column.', 'sudo docker ps'),
    st('Copy the file.', 'From first, to second. The side with "name:" is the container.', `sudo docker cp /tmp/${v.f} ${n}:${v.p}/`, ok),
    st('Check inside the container.', 'You can run one single command without stepping in.', `sudo docker exec ${n} ls ${v.p}`, ran(/docker exec/))],
  checks: [ck('The file is in the container, unchanged', ok)],
}; });

lab('day-38', 'docker', 38, 'Pull an image and give it a new tag', [{ h: 'stapp03', a: 'busybox:musl', b: 'busybox:blog' }, { h: 'stapp01', a: 'nginx:alpine', b: 'nginx:shop' }], v => ({
  goal: 'A tag is only a label. One image can have many labels.',
  ticket: [`Pull the image ${v.a} on ${NM[v.h]}`, `Tag it again as ${v.b}`],
  steps: [login(v.h), st('Download the image.', 'pull downloads. It does not start anything.', `sudo docker pull ${v.a}`, w => !!img(w, v.h, v.a)),
    st('Add the new label.', 'Old name first, new name second.', `sudo docker tag ${v.a} ${v.b}`, w => !!img(w, v.h, v.b)),
    st('Check it.', 'Both lines have the same IMAGE ID: it is one image with two labels.', 'sudo docker images', ran(/docker (images|image ls)/))],
  checks: [ck(`${v.a} is there`, w => img(w, v.h, v.a)), ck(`${v.b} is the same image`, w => img(w, v.h, v.b) && img(w, v.h, v.b).id === (img(w, v.h, v.a) || {}).id)],
}));

lab('day-39', 'docker', 39, 'Save a container as an image', [{ h: 'stapp01', i: 'news:datacenter' }, { h: 'stapp02', i: 'demo:nautilus' }], v => { const ok = w => (img(w, v.h, v.i) || {}).by === 'commit'; return {
  goal: 'Somebody changed things inside a container and wants to keep them. commit takes a photo of the container and saves it as an image.',
  ticket: [`On ${NM[v.h]}, create an image ${v.i} from the running container ubuntu_latest`],
  running: [[v.h, 'docker run -dit --name ubuntu_latest ubuntu']],
  steps: [login(v.h), st('Find the container.', 'Check its name.', 'sudo docker ps'), st('Save it as an image.', 'Container name first, then the new image name.', `sudo docker commit ubuntu_latest ${v.i}`, ok), listImages],
  checks: [ck(`Image ${v.i} was made from the container`, ok)],
}; });

lab('day-40', 'docker', 40, 'Install Apache inside a container', [{ h: 'stapp01', p: '8082' }, { h: 'stapp03', p: '6300' }], v => { const box = w => H(w, con(w, v.h, 'kkloud').id), C = '/etc/apache2/ports.conf', set = w => new RegExp(`^Listen ${v.p}$`, 'm').test(txt(w, box(w).name, C)), run = w => (box(w).services.apache2 || {}).active; return {
  goal: 'You step into a running container and set up a program there, as if it were a small server.',
  ticket: [`On ${NM[v.h]}, in the running container kkloud: install apache2 with apt`, `Make Apache listen on port ${v.p}`, 'Start Apache and leave the container running'],
  running: [[v.h, 'docker run -dit --name kkloud ubuntu']],
  steps: [login(v.h),
    st('Step inside.', 'The prompt changes: you are in the container now.', 'sudo docker exec -it kkloud bash', w => at(box(w).name)(w)),
    st('Update the package list.', 'Containers are kept small, so they start with an empty list. This container is Ubuntu: it uses apt, not yum.', 'apt update', w => box(w).aptUp),
    st('Install Apache.', 'On Ubuntu the package is called apache2, not httpd. You are root in here, so no sudo.', 'apt install -y apache2', w => box(w).packages.has('apache2')),
    st('Change the port.', 'Many containers have no vi, so sed is very useful here.', `sed -i 's/Listen 80/Listen ${v.p}/' ${C}`, set),
    st('Start Apache.', 'Containers normally have no systemctl. The older command "service" works.', 'service apache2 start', run),
    st('Test it.', 'Still inside the container.', `curl localhost:${v.p}`, ran(/^curl/)),
    st('Step out.', 'exit leaves the container, and it keeps running.', 'exit', at(v.h))],
  checks: [ck('apache2 is installed in kkloud', w => box(w).packages.has('apache2')), ck(`It listens on ${v.p}`, set), ck('Apache runs, and so does the container', w => run(w) && up(w, v.h, 'kkloud'))],
}; });

lab('day-41', 'docker', 41, 'Write a Dockerfile for Apache', [{ h: 'stapp02', p: '5002' }, { h: 'stapp03', p: '8089' }], v => { const f = '/opt/docker/Dockerfile', T = w => txt(w, v.h, f), built = w => D(w, v.h).images.some(i => i.run && i.from === 'ubuntu:24.04'); return {
  goal: 'What you did by hand on Day 40, you now write down as a recipe. Then anybody can repeat it.',
  ticket: [`On ${NM[v.h]}, create ${f} (capital D)`, 'Base image: ubuntu:24.04', `Install apache2 and make it work on port ${v.p}`, 'Do not change other Apache settings'],
  setup: w => mkd(w, v.h, '/opt/docker'),
  steps: [login(v.h),
    st('Write the recipe.', 'FROM = start image. RUN = run a command while building. EXPOSE = write down which port it uses. CMD = what to run when the container starts. "FOREGROUND" keeps Apache in front: when the main program ends, the container ends.', `sudo vi ${f}`, w => /^FROM ubuntu:24\.04/m.test(T(w)) && /apache2/.test(T(w)) && T(w).includes(v.p), file(f, `FROM ubuntu:24.04\nRUN apt update && apt install -y apache2\nRUN sed -i 's/Listen 80/Listen ${v.p}/' /etc/apache2/ports.conf\nEXPOSE ${v.p}\nCMD ["apache2ctl", "-D", "FOREGROUND"]\n`)),
    st('Build it to test the recipe.', 'The last word is the folder where the Dockerfile is.', 'sudo docker build -t apache-test /opt/docker', built)],
  checks: [ck('The base image is ubuntu:24.04', w => /^FROM\s+ubuntu:24\.04\s*$/m.test(T(w))), ck('It installs apache2', w => /install[^\n]*apache2/.test(T(w))), ck(`It uses port ${v.p}`, w => T(w).includes('Listen ' + v.p)), ck('It starts Apache', w => /^(CMD|ENTRYPOINT)/m.test(T(w))), ck('The recipe builds without errors', built)],
}; });

lab('day-42', 'docker', 42, 'Create a Docker network', [{ h: 'stapp02', n: 'blog', d: 'macvlan', s: '10.10.1.0/24' }, { h: 'stapp01', n: 'media', d: 'bridge', s: '192.168.30.0/24' }], v => { const n = w => D(w, v.h).nets.find(q => q.name === v.n) || {}, ip = w => n(w).subnet === v.s && n(w).range === v.s; return {
  goal: 'A network lets containers talk to each other. You choose its name, its type and its address range.',
  ticket: [`On ${NM[v.h]}, create a docker network named ${v.n}`, `Use the ${v.d} driver`, `Subnet ${v.s} and IP range ${v.s}`],
  steps: [login(v.h), st('Create the network.', '-d here means "driver" (the type of network). In docker run it meant "detached". The subnet is the group of addresses, the ip-range is the part Docker may give out.', `sudo docker network create -d ${v.d} --subnet ${v.s} --ip-range ${v.s} ${v.n}`, w => n(w).driver === v.d && ip(w)), st('Check it.', 'Your network is in the list.', 'sudo docker network ls')],
  checks: [ck(`Network ${v.n} uses ${v.d}`, w => n(w).driver === v.d), ck('Subnet and IP range are right', ip)],
}; });

lab('day-43', 'docker', 43, 'Connect a port', [{ h: 'stapp02', n: 'ecommerce', i: 'nginx:stable', p: '3003' }, { h: 'stapp01', n: 'official', i: 'nginx:alpine-perl', p: '8083' }], v => ({
  goal: 'Port mapping opens a door from the server to the container.',
  ticket: [`On ${NM[v.h]}, pull the ${v.i} image`, `Create a container named ${v.n} from it`, `Map host port ${v.p} to container port 80`, 'Keep it running'],
  steps: [login(v.h), st('Download the image.', 'Exactly this tag.', `sudo docker pull ${v.i}`, w => !!img(w, v.h, v.i)), st('Run it with the port.', '-p HOST:CONTAINER. Outside first, inside second.', `sudo docker run -d --name ${v.n} -p ${v.p}:80 ${v.i}`, w => port(w, v.h, v.n, v.p + ':80')), st('Test it.', 'You should see the welcome page.', `curl localhost:${v.p}`, ran(/^curl/))],
  checks: [ck(`${v.n} runs from ${v.i}`, w => up(w, v.h, v.n) && con(w, v.h, v.n).image === v.i), ck(`Port ${v.p} leads to 80`, w => port(w, v.h, v.n, v.p + ':80'))],
}));

lab('day-44', 'docker', 44, 'Write a docker compose file', [{ h: 'stapp01', p: '8086', vol: '/opt/itadmin' }, { h: 'stapp02', p: '5000', vol: '/opt/dba' }], v => { const f = '/opt/docker/docker-compose.yml', vol = v.vol + ':/usr/local/apache2/htdocs'; return {
  goal: 'A long docker run command is hard to remember. Compose writes the same thing in a file.',
  ticket: [`On ${NM[v.h]}, create ${f}`, 'Use the httpd:latest image. The container name must be httpd', `Map host port ${v.p} to container port 80`, `Map the host folder ${v.vol} to /usr/local/apache2/htdocs`, 'Start it'],
  setup: w => { mkd(w, v.h, '/opt/docker'); put(w, v.h, v.vol + '/index.html', '<h1>Hello from the volume</h1>\n'); },
  steps: [login(v.h),
    st('Write the file.', 'Spaces matter in YAML: two more spaces mean "this belongs to the line above". Never use Tab. A volume shares a folder of the server with the container.', `sudo vi ${f}`, w => /services:/.test(txt(w, v.h, f)), file(f, `services:\n  web:\n    image: httpd:latest\n    container_name: httpd\n    ports:\n      - "${v.p}:80"\n    volumes:\n      - ${vol}\n`)),
    st('Start everything in the file.', 'up = create and start. -d = in the background. -f = which file.', `sudo docker compose -f ${f} up -d`, w => up(w, v.h, 'httpd')),
    st('Test it.', 'The page comes from the folder on the server.', `curl localhost:${v.p}`, ran(/^curl/))],
  checks: [ck('Container httpd runs from httpd:latest', w => up(w, v.h, 'httpd') && con(w, v.h, 'httpd').image === 'httpd:latest'), ck(`Port ${v.p}:80 is mapped`, w => port(w, v.h, 'httpd', v.p + ':80')), ck('The volume is mapped', w => up(w, v.h, 'httpd') && con(w, v.h, 'httpd').vols.includes(vol))],
}; });

const SED = 'sed -i "s/Listen 80/Listen 8080/g" /usr/local/apache2/conf/httpd.conf';
lab('day-45', 'docker', 45, 'Repair a broken Dockerfile', [{ h: 'stapp01', bad: `IMAGE httpd:2.4.43\n\nADD ${SED}\n\nCOPY html/index.html /usr/local/apache2/htdocs/\n` }, { h: 'stapp03', bad: `FROM httpd:2.4.43\n\nRUNN ${SED}\n\nCOPY index.html /usr/local/apache2/htdocs/\n` }], v => { const f = '/opt/docker/Dockerfile', T = w => txt(w, v.h, f), good = `FROM httpd:2.4.43\n\nRUN ${SED}\n\nCOPY html/index.html /usr/local/apache2/htdocs/\n`, im = w => D(w, v.h).images.find(i => i.run && i.from === 'httpd:2.4.43'); return {
  goal: 'Real work is often repair work. Method: build, read the error, fix one thing, build again.',
  ticket: [`On ${NM[v.h]}, the Dockerfile in /opt/docker does not build. Fix it`, 'Do not change the base image or the content of the files (like index.html)'],
  setup: w => { put(w, v.h, f, v.bad); put(w, v.h, '/opt/docker/html/index.html', '<h1>Works</h1>\n'); },
  steps: [login(v.h), st('Go to the folder.', 'The Dockerfile is here.', 'cd /opt/docker'),
    st('Build it and read the error.', 'The error names the line and the word it does not know.', 'sudo docker build -t test .', ran(/docker build/, { any: true })),
    st('Read the file.', 'Compare with the recipe words you know: FROM, RUN, COPY, CMD. FROM is always first. RUN is for commands. COPY needs a file that exists.', 'cat Dockerfile'),
    st('Fix it.', 'Look at the first word of each line.', 'sudo vi Dockerfile', w => /^FROM httpd:2\.4\.43/m.test(T(w)) && /^RUN sed/m.test(T(w)) && /^COPY (\.\/)?html\/index/m.test(T(w)), file('Dockerfile', good)),
    st('Build again.', 'No error means fixed.', 'sudo docker build -t test .', w => !!im(w))],
  checks: [ck('The base image is still httpd:2.4.43', w => im(w) && /^FROM\s+httpd:2\.4\.43/m.test(T(w))), ck('It builds', im), ck('index.html is in the image', w => (((im(w) || {}).fs || {})['/usr/local/apache2/htdocs/index.html'] || { c: '' }).c.includes('Works'))],
}; });

lab('day-46', 'docker', 46, 'Website and database with compose', [{ h: 'stapp01', w: 'php_blog', d: 'mysql_blog', p: '8088' }, { h: 'stapp03', w: 'php_host', d: 'mysql_host', p: '6200' }], v => { const f = '/opt/data/docker-compose.yml'; return {
  goal: 'Real apps have more than one part. One compose file starts them all together.',
  ticket: [`On ${NM[v.h]}, create ${f} with two services: web and db`, `web: container name ${v.w}, image php:apache, port ${v.p}:80, volume /var/www/html:/var/www/html`, `db: container name ${v.d}, image mariadb:latest, port 3306:3306, volume /var/lib/mysql:/var/lib/mysql`, 'db environment: MYSQL_DATABASE, a user, and passwords of your choice', 'Start it'],
  setup: w => { mkd(w, v.h, '/opt/data'); put(w, v.h, '/var/www/html/index.php', '<h1>Blog</h1>\n'); },
  steps: [login(v.h),
    st('Write the file.', 'Two services, next to each other with the same number of spaces. "environment" gives settings to the program inside. A database refuses to start without a root password.', `sudo vi ${f}`, w => /db:/.test(txt(w, v.h, f)), file(f, `services:\n  web:\n    image: php:apache\n    container_name: ${v.w}\n    ports:\n      - "${v.p}:80"\n    volumes:\n      - /var/www/html:/var/www/html\n  db:\n    image: mariadb:latest\n    container_name: ${v.d}\n    ports:\n      - "3306:3306"\n    volumes:\n      - /var/lib/mysql:/var/lib/mysql\n    environment:\n      MYSQL_DATABASE: database_blog\n      MYSQL_USER: bloguser\n      MYSQL_PASSWORD: S0meP@ss\n      MYSQL_ROOT_PASSWORD: R00tP@ss\n`)),
    st('Start both.', 'One command, two containers.', `sudo docker compose -f ${f} up -d`, w => up(w, v.h, v.w) && up(w, v.h, v.d)), listRunning],
  checks: [ck(`${v.w} is running on ${v.p}`, w => port(w, v.h, v.w, v.p + ':80')), ck(`${v.d} is running`, w => up(w, v.h, v.d)), ck('The database name is set', w => up(w, v.h, v.d) && con(w, v.h, v.d).env.some(e => /^(MYSQL|MARIADB)_DATABASE=./.test(e)))],
}; });

lab('day-47', 'docker', 47, 'Put a Python app in a container', [{ h: 'stapp01', p: '8094', q: '6100' }, { h: 'stapp02', p: '8097', q: '3002' }], v => { const f = '/python_app/Dockerfile', T = w => txt(w, v.h, f), n = 'pythonapp_nautilus', i = 'nautilus/python-app'; return {
  goal: 'Almost every Python app uses this same recipe: copy the code, install what it needs, run it.',
  ticket: [`On ${NM[v.h]}, create ${f} for the app in /python_app/src`, `Use a python image, install the requirements from src/requirements.txt, expose port ${v.q}, run server.py`, `Build the image ${i}`, `Run a container ${n}, port ${v.p} to ${v.q}`],
  setup: w => { put(w, v.h, '/python_app/src/requirements.txt', 'flask\n'); put(w, v.h, '/python_app/src/server.py', 'print("Welcome to xFusionCorp Industries!")\n'); },
  steps: [login(v.h),
    st('Write the Dockerfile.', 'WORKDIR = the folder to work in, inside the image. COPY src/ . puts the code there. RUN pip install gets the libraries. CMD starts the app.', `sudo vi ${f}`, w => /^FROM python/m.test(T(w)) && /CMD/.test(T(w)), file(f, `FROM python:3.12\nWORKDIR /app\nCOPY src/ .\nRUN pip install -r requirements.txt\nEXPOSE ${v.q}\nCMD ["python", "server.py"]\n`)),
    st('Build it.', 'The slash is allowed in a name.', `sudo docker build -t ${i} /python_app`, w => !!img(w, v.h, i)),
    st('Run it.', 'Outside port first, inside port second.', `sudo docker run -d --name ${n} -p ${v.p}:${v.q} ${i}`, w => up(w, v.h, n)), listRunning],
  checks: [ck('The Dockerfile has all parts', w => /^FROM\s+python/m.test(T(w)) && /pip3? install.*-r/.test(T(w)) && T(w).includes('EXPOSE ' + v.q) && /server\.py/.test(T(w))), ck('The image is built', w => img(w, v.h, i)), ck(`The container runs with ${v.p}:${v.q}`, w => port(w, v.h, n, `${v.p}:${v.q}`))],
}; });
})(typeof window !== 'undefined' ? window : globalThis);
