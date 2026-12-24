(function (root) {
'use strict';
const { S, lab, st, ck, ran, file, F, txt, put, kg, podUp, depUp, kapply } = typeof module !== 'undefined' ? require('./kit.js') : root.LABKIT;
const getPods = (t, why) => st(t, why, 'kubectl get pods', ran(/kubectl get/));
const pod = (w, n) => kg(w, 'Pod', n);
const c0 = (w, n) => (pod(w, n) || { spec: { containers: [{}] } }).spec.containers[0];
const dep0 = (w, n) => { const d = kg(w, 'Deployment', n); return d ? d.spec.template.spec.containers[0] : {}; };
const POD = v => `apiVersion: v1
kind: Pod
metadata:
  name: ${v.n}
  labels:
    app: ${v.l}
spec:
  containers:
    - name: ${v.c}
      image: ${v.i}
`;
const DEP = v => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${v.n}
spec:
  replicas: ${v.r || 1}
  selector:
    matchLabels:
      app: ${v.n}
  template:
    metadata:
      labels:
        app: ${v.n}
    spec:
      containers:
        - name: ${v.c}
          image: ${v.i}
`;

/* ---------------- basics ---------------- */
lab('k8s-first', 'kubernetes', 0, 'Your first pod', [{ n: 'web', i: 'nginx:latest' }, { n: 'cache', i: 'redis:alpine' }], v => { const made = ran(/kubectl (run|apply|create)/); return {
  goal: 'Docker runs containers on one computer. Kubernetes looks after containers on many computers. Its smallest unit is a pod: a wrapper around a container.',
  ticket: [`Run a pod named ${v.n} with the image ${v.i}`, 'Look at its details', 'Delete it'],
  steps: [
    st('See the computers in the cluster.', 'kubectl is your remote control for Kubernetes. In KodeKloud it is ready on the jump host, so no ssh is needed. A "node" is one computer.', 'kubectl get nodes'),
    st('Start a pod.', 'Very close to docker run.', `kubectl run ${v.n} --image=${v.i}`, w => !!pod(w, v.n)),
    getPods('See the pods.', 'READY 1/1 and STATUS Running is what you want. You will type this command hundreds of times.'),
    st('See the details.', 'When a pod has a problem, the reason is in the last lines, under "Events".', `kubectl describe pod ${v.n}`, ran(/kubectl describe/)),
    st('Delete it.', 'It is gone, and nobody starts it again. In the next lab we fix that.', `kubectl delete pod ${v.n}`, w => !pod(w, v.n))],
  checks: [ck('You started the pod', made), ck('You looked at the details', ran(/kubectl describe/)), ck('The pod is deleted', w => made(w) && !pod(w, v.n))],
}; });

lab('k8s-deploy', 'kubernetes', 0, 'Deployments: pods that heal themselves', [{ n: 'shop', r: 3 }, { n: 'blog', r: 4 }], v => { const ps = w => S.podsOf(w, kg(w, 'Deployment', v.n)); return {
  goal: 'A deployment is a manager. You say "I want 3 copies", and it keeps 3 alive, always.',
  ticket: [`Create a deployment ${v.n} with the image nginx:latest`, `Scale it to ${v.r} copies`, 'Delete one pod and watch it come back'],
  steps: [
    st('Create the deployment.', 'You create the manager. The manager creates the pod.', `kubectl create deployment ${v.n} --image=nginx:latest`, w => !!kg(w, 'Deployment', v.n)),
    getPods('Look at the pods.', `The pod name starts with ${v.n}, then has random letters.`),
    st(`Ask for ${v.r} copies.`, 'Replica means copy.', `kubectl scale deployment ${v.n} --replicas=${v.r}`, w => kg(w, 'Deployment', v.n).spec.replicas === v.r),
    getPods('Look again.', `Now there are ${v.r}. Copy one of the names.`),
    st('Delete one pod.', 'Put a real pod name in place of <POD>.', 'kubectl delete pod <POD>', ran(/kubectl delete pod/), { sub: w => ['<POD>', ps(w)[0].metadata.name] }),
    getPods('Look once more.', `Still ${v.r}! Look at the AGE: one is brand new. The manager replaced it.`)],
  checks: [ck(`${v.n} has ${v.r} running copies`, w => depUp(w, v.n) && ps(w).length === v.r), ck('You deleted a pod', ran(/kubectl delete pod/))],
}; });

lab('k8s-yaml', 'kubernetes', 0, 'YAML: read it and write it', [{ n: 'hello', l: 'hello_app', c: 'hello-container', i: 'nginx:latest' }, { n: 'greeter', l: 'greet_app', c: 'greet-container', i: 'httpd:latest' }], v => { const T = w => txt(w, 'jumphost', '/home/thor/pod.yml'); return {
  goal: 'In real work you describe what you want in a file, then give the file to Kubernetes. Every file has the same four parts.',
  ticket: [`Write pod.yml: a pod ${v.n}, label app: ${v.l}, container ${v.c}, image ${v.i}`, 'Apply it'],
  steps: [
    st('Let kubectl write a first draft for you.', '--dry-run=client means "do not create it, only pretend". -o yaml prints it as YAML, and > saves it. Use this trick in KodeKloud: you never have to remember YAML.', `kubectl run ${v.n} --image=${v.i} --dry-run=client -o yaml > pod.yml`, w => !!T(w)),
    st('Read it.', 'The four parts: apiVersion (which rule book), kind (what thing), metadata (its name and labels), spec (what is inside).', 'cat pod.yml'),
    st('Change the label and the container name.', 'Spaces show what belongs to what. Two spaces per level, and no Tab. The dash - starts a list item.', 'vi pod.yml', w => T(w).includes(v.c) && T(w).includes(v.l), file('pod.yml', POD(v))),
    st('Give it to Kubernetes.', 'apply = make the cluster look like this file.', 'kubectl apply -f pod.yml', w => podUp(w, pod(w, v.n))),
    st('Check the labels too.', 'describe shows them.', `kubectl describe pod ${v.n}`, ran(/kubectl (describe|get)/))],
  checks: [ck(`Pod ${v.n} is running`, w => podUp(w, pod(w, v.n))), ck(`Label app=${v.l}`, w => pod(w, v.n) && (pod(w, v.n).metadata.labels || {}).app === v.l), ck(`Container name is ${v.c}`, w => c0(w, v.n).name === v.c)],
}; });

/* ---------------- KodeKloud days ---------------- */
/* most days have the same shape: write a file, apply it, check it */
const day = (n, title, vals, make) => lab('day-' + n, 'kubernetes', n, title, vals, v => { const o = make(v), f = 'app.yml'; return { ...o, steps: [
  st('Write the YAML file.', o.how + ' (You may choose the file name yourself.)', `vi ${f}`, w => !!txt(w, 'jumphost', '/home/thor/' + f) || o.ok(w), file(f, o.yaml)),
  st('Apply it.', 'If there is an error, read the line number, open the file again, and look at the spaces.', `kubectl apply -f ${f}`, o.ok),
  ...(o.more || [getPods('Check it.', 'The STATUS must be Running.')])] }; });

day(48, 'Create a pod', [{ n: 'pod-httpd', l: 'httpd_app', c: 'httpd-container', i: 'httpd:latest' }, { n: 'pod-nginx', l: 'nginx_app', c: 'nginx-container', i: 'nginx:latest' }], v => ({
  goal: 'The first Kubernetes task: one pod with exact names.',
  ticket: [`Create a pod named ${v.n} using the image ${v.i}`, `Set the label app to ${v.l}`, `Name the container ${v.c}`],
  yaml: POD(v), how: 'There are three names here, and beginners mix them up: the pod name (metadata.name), the label (metadata.labels.app) and the container name (spec.containers).',
  ok: w => podUp(w, pod(w, v.n)),
  checks: [ck(`Pod ${v.n} is running`, w => podUp(w, pod(w, v.n))), ck('Label is correct', w => pod(w, v.n) && (pod(w, v.n).metadata.labels || {}).app === v.l), ck('Container name and image are correct', w => c0(w, v.n).name === v.c && c0(w, v.n).image === v.i)],
}));

lab('day-49', 'kubernetes', 49, 'Create a deployment', [{ n: 'nginx', i: 'nginx:latest' }, { n: 'httpd', i: 'httpd:latest' }], v => ({
  goal: 'One command is enough for this task.',
  ticket: [`Create a deployment named ${v.n} using the image ${v.i} (write the tag)`],
  steps: [st('Create it.', 'Write :latest too. The checker looks for the exact text.', `kubectl create deployment ${v.n} --image=${v.i}`, w => depUp(w, v.n)), st('Check it.', 'READY must be 1/1.', 'kubectl get deployments', ran(/kubectl get/))],
  checks: [ck(`Deployment ${v.n} is running`, w => depUp(w, v.n)), ck(`Image is ${v.i}`, w => dep0(w, v.n).image === v.i)],
}));

day(50, 'Limit memory and CPU', [{ n: 'httpd-pod', c: 'httpd-container', i: 'httpd:latest', a: '15Mi', b: '20Mi' }, { n: 'web-pod', c: 'web-container', i: 'nginx:latest', a: '50Mi', b: '100Mi' }], v => { const r = (w, k, m) => { const q = (c0(w, v.n).resources || {})[k] || {}; return q.memory === m && q.cpu === '100m'; }; return {
  goal: 'One hungry app can eat all the memory of a server. Limits stop that.',
  ticket: [`Create a pod ${v.n} with a container ${v.c}, image ${v.i}`, `Requests: memory ${v.a}, CPU 100m`, `Limits: memory ${v.b}, CPU 100m`],
  yaml: `apiVersion: v1
kind: Pod
metadata:
  name: ${v.n}
spec:
  containers:
    - name: ${v.c}
      image: ${v.i}
      resources:
        requests:
          memory: ${v.a}
          cpu: 100m
        limits:
          memory: ${v.b}
          cpu: 100m
`, how: 'request = "please keep at least this for me". limit = "never more than this". 100m CPU is one tenth of a processor. Mi is about a megabyte.',
  ok: w => podUp(w, pod(w, v.n)),
  checks: [ck(`Pod ${v.n} is running`, w => podUp(w, pod(w, v.n))), ck('Requests are right', w => r(w, 'requests', v.a)), ck('Limits are right', w => r(w, 'limits', v.b))],
}; });

lab('day-51', 'kubernetes', 51, 'Update an app without stopping it', [{ i: 'nginx:1.18' }, { i: 'nginx:1.19' }], v => { const n = 'nginx-deployment', ok = w => dep0(w, n).image === v.i; return {
  goal: 'A rolling update replaces the pods one by one, so users never see the site down.',
  ticket: [`Update the deployment ${n} to the image ${v.i}`, 'All pods must be running after the update'],
  setup: w => kapply(w, DEP({ n, c: 'nginx-container', i: 'nginx:1.16', r: 3 })),
  steps: [st('Look at the deployment.', '3 of 3 are ready.', 'kubectl get deployments', ran(/kubectl get/)),
    st('Find the name of the container.', 'You need it in the next command. Look under "containers". It is not always the same as the deployment name!', `kubectl describe deployment ${n}`, ran(/kubectl (describe|get .*yaml)/)),
    st('Set the new image.', 'container-name=new-image', `kubectl set image deployment/${n} nginx-container=${v.i}`, ok),
    st('Wait for it to finish.', 'It tells you when all pods are replaced.', `kubectl rollout status deployment/${n}`)],
  checks: [ck(`The image is ${v.i}`, ok), ck('All pods are running', w => ok(w) && depUp(w, n))],
}; });

lab('day-52', 'kubernetes', 52, 'Go back to the old version', [{ n: 'nginx-deployment' }, { n: 'web-deployment' }], v => { const ok = w => dep0(w, v.n).image === 'nginx:1.16'; return {
  goal: 'The new release has a bug. Kubernetes remembers the old version, so one command brings it back.',
  ticket: [`Roll back the deployment ${v.n} to the previous revision`],
  setup: w => ['nginx:1.16', 'nginx:stable'].forEach(i => kapply(w, DEP({ n: v.n, c: 'nginx-container', i, r: 3 }))),
  steps: [st('See the versions.', 'Each change made a new revision.', `kubectl rollout history deployment/${v.n}`), st('Go back one version.', 'undo = back to the one before.', `kubectl rollout undo deployment/${v.n}`, ok), st('Check it.', 'It must say: successfully rolled out.', `kubectl rollout status deployment/${v.n}`)],
  checks: [ck('The old image is back', ok), ck('All pods are running', w => ok(w) && depUp(w, v.n))],
}; });

const mount = (w, n, vol, i, p) => { const q = pod(w, n), c = q && q.spec.containers[i]; return !!c && (c.volumeMounts || []).some(m => m.name === vol && m.mountPath === p); };
day(54, 'Two containers share a folder', [{ n: 'volume-share-devops', i: 'ubuntu:latest', c: 'volume-container-devops', p: '/tmp/beta', q: '/tmp/cluster', f: 'beta.txt' }, { n: 'volume-share-datacenter', i: 'fedora:latest', c: 'volume-container-datacenter', p: '/tmp/official', q: '/tmp/games', f: 'official.txt' }], v => ({
  goal: 'Containers in one pod have separate disks. An emptyDir volume is a shared folder between them.',
  ticket: [`Create a pod ${v.n} with two containers: ${v.c}-1 and ${v.c}-2, both ${v.i}, both running "sleep 3600"`, `Volume volume-share of type emptyDir: mounted at ${v.p} in the first and ${v.q} in the second`, `In the first container create ${v.p}/${v.f}. It must appear in ${v.q} of the second`],
  yaml: `apiVersion: v1
kind: Pod
metadata:
  name: ${v.n}
spec:
  volumes:
    - name: volume-share
      emptyDir: {}
  containers:
${[[1, v.p], [2, v.q]].map(([k, m]) => `    - name: ${v.c}-${k}
      image: ${v.i}
      command: ["sleep", "3600"]
      volumeMounts:
        - name: volume-share
          mountPath: ${m}
`).join('')}`, how: 'volumes creates the shared folder. volumeMounts says where each container sees it. Both must use the same volume name. "sleep 3600" keeps the container alive, because Ubuntu alone has nothing to do and would stop.',
  ok: w => podUp(w, pod(w, v.n)),
  more: [st('Create a file through the first container.', '-c picks the container. Everything after -- is the command to run inside.', `kubectl exec ${v.n} -c ${v.c}-1 -- touch ${v.p}/${v.f}`, ran(/kubectl exec/)), st('Look from the second container.', 'The same file, seen through another door.', `kubectl exec ${v.n} -c ${v.c}-2 -- ls ${v.q}`, w => w.log.some(l => /kubectl exec/.test(l.line) && l.out.includes(v.f)))],
  checks: [ck('The pod runs with two containers', w => podUp(w, pod(w, v.n)) && pod(w, v.n).spec.containers.length === 2), ck('Both mount the same emptyDir', w => mount(w, v.n, 'volume-share', 0, v.p) && mount(w, v.n, 'volume-share', 1, v.q)), ck('The file is visible in the second container', w => { const p = pod(w, v.n), b = p && p._box && p._box[v.c + '-2']; return b && F(w, b, `${v.q}/${v.f}`); })],
}));

const LOOP = 'while true; do cat /var/log/nginx/access.log /var/log/nginx/error.log; sleep 30; done';
day(55, 'Add a sidecar container', [{ n: 'webserver', v: 'shared-logs' }, { n: 'web-logs', v: 'log-share' }], v => ({
  goal: 'A sidecar is a helper that sits next to the main app. Here the main app writes logs, and the helper reads them.',
  ticket: [`Create a pod ${v.n} with an emptyDir volume ${v.v}`, 'Container nginx-container, image nginx:latest', `Container sidecar-container, image ubuntu:latest, command: sh -c "${LOOP}"`, 'Mount the volume at /var/log/nginx in both'],
  yaml: `apiVersion: v1
kind: Pod
metadata:
  name: ${v.n}
spec:
  volumes:
    - name: ${v.v}
      emptyDir: {}
  containers:
    - name: nginx-container
      image: nginx:latest
      volumeMounts:
        - name: ${v.v}
          mountPath: /var/log/nginx
    - name: sidecar-container
      image: ubuntu:latest
      command: ["sh", "-c", "${LOOP}"]
      volumeMounts:
        - name: ${v.v}
          mountPath: /var/log/nginx
`, how: 'It is Day 54 again: one shared volume, two containers. Copy the command exactly.',
  ok: w => podUp(w, pod(w, v.n)),
  checks: [ck('The pod is running 2/2', w => podUp(w, pod(w, v.n)) && pod(w, v.n).spec.containers.length === 2), ck('Container names are correct', w => pod(w, v.n) && ['nginx-container', 'sidecar-container'].every(n => pod(w, v.n).spec.containers.some(c => c.name === n))), ck('Both use the shared volume', w => [0, 1].every(i => mount(w, v.n, v.v, i, '/var/log/nginx')))],
}));

const SVC = (n, app, np) => `---
apiVersion: v1
kind: Service
metadata:
  name: ${n}
spec:
  type: NodePort
  selector:
    app: ${app}
  ports:
    - port: 80
      targetPort: 80
      nodePort: ${np}
`;
day(56, 'Web server with a service', [{ d: 'nginx-deployment', s: 'nginx-service', np: 30011 }, { d: 'web-deployment', s: 'web-service', np: 30080 }], v => { const s = w => kg(w, 'Service', v.s), d = w => kg(w, 'Deployment', v.d); return {
  goal: 'Pods come and go, and their addresses change. A service is a fixed address in front of them.',
  ticket: [`Create a deployment ${v.d}: image nginx:latest, container nginx-container, 3 replicas`, `Create a NodePort service ${v.s} with nodePort ${v.np}`],
  yaml: DEP({ n: v.d, c: 'nginx-container', i: 'nginx:latest', r: 3 }) + SVC(v.s, v.d, v.np), how: 'Two things in one file, separated by ---. The service finds its pods by label: its selector must be the same as the labels in the pod template. NodePort opens a door on the server, between 30000 and 32767.',
  ok: w => depUp(w, v.d) && !!s(w), more: [st('See everything.', '"all" shows pods, services and deployments.', 'kubectl get all', ran(/kubectl get/))],
  checks: [ck('3 pods are running', w => depUp(w, v.d) && S.podsOf(w, d(w)).length === 3), ck(`Service opens port ${v.np}`, w => s(w) && s(w).spec.type === 'NodePort' && s(w).spec.ports[0].nodePort === v.np), ck('The service finds the pods', w => s(w) && d(w) && s(w).spec.selector && Object.entries(s(w).spec.selector).every(([k, q]) => d(w).spec.template.metadata.labels[k] === q))],
}; });

day(57, 'Environment variables', [{ n: 'print-envars-greeting', g: 'Welcome to', c: 'DevOps', p: 'Industries' }, { n: 'print-envars-hello', g: 'Hello', c: 'Nautilus', p: 'Group' }], v => { const done = w => pod(w, v.n) && S.podState(w, pod(w, v.n))[0] === 'Completed'; return {
  goal: 'Environment variables are small notes you give to a program when it starts.',
  ticket: [`Create a pod ${v.n}, container print-env-container, image busybox:latest`, `Variables: GREETING="${v.g}", COMPANY="${v.c}", GROUP="${v.p}"`, "Command: /bin/sh -c 'echo \"$(GREETING) $(COMPANY) $(GROUP)\"'", 'restartPolicy: Never'],
  yaml: `apiVersion: v1
kind: Pod
metadata:
  name: ${v.n}
spec:
  restartPolicy: Never
  containers:
    - name: print-env-container
      image: busybox:latest
      command: ["/bin/sh", "-c", 'echo "$(GREETING) $(COMPANY) $(GROUP)"']
      env:
        - name: GREETING
          value: "${v.g}"
        - name: COMPANY
          value: "${v.c}"
        - name: GROUP
          value: "${v.p}"
`, how: 'The command prints one line and ends. Without restartPolicy: Never, Kubernetes would start it again and again (CrashLoopBackOff).',
  ok: done, more: [st('Read what it printed.', 'logs shows the output of the container.', `kubectl logs ${v.n}`)],
  checks: [ck('The pod is Completed', done), ck('All three variables are right', w => { const e = Object.fromEntries((c0(w, v.n).env || []).map(q => [q.name, q.value])); return e.GREETING === v.g && e.COMPANY === v.c && e.GROUP === v.p; })],
}; });

lab('day-59', 'kubernetes', 59, 'Find out why a deployment is broken', [{ im: 'redis:alpin', cm: 'redis-cofig' }, { im: 'redis:apline', cm: 'redis-config' }], v => { const n = 'redis-deployment'; return {
  goal: 'Somebody made spelling mistakes in a deployment. Kubernetes tells you exactly which ones, if you know where to look.',
  ticket: [`The deployment ${n} was working, but after a change its pods do not run. Fix it`],
  setup: w => { kapply(w, 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: redis-config\ndata:\n  redis-config: maxmemory 2mb\n'); kapply(w, DEP({ n, c: 'redis-container', i: v.im }) + `      volumes:\n        - name: config\n          configMap:\n            name: ${v.cm}\n`); },
  steps: [
    getPods('Look at the pods.', 'Not Running. The STATUS gives the first clue: ImagePull = wrong image name. ContainerCreating for a long time = something it needs is missing.'),
    st('Ask for the reason.', 'Always read "Events" at the bottom. Without a name it shows all pods.', 'kubectl describe pods', ran(/kubectl describe/)),
    st('See which config maps exist.', 'Compare the name with the one in the deployment.', 'kubectl get configmap', ran(/kubectl get (cm|configmaps?)/)),
    st('Fix the deployment.', 'edit opens the live settings in vi. The image must be redis:alpine and the configMap name must be redis-config. Correct what is wrong, then Esc and :wq.', `kubectl edit deployment ${n}`, w => depUp(w, n), file('the live settings', null, { edit: t => t.replace(v.im, 'redis:alpine').replace(v.cm, 'redis-config') })),
    getPods('Check it.', 'Now it is Running.')],
  checks: [ck('The pod is running', w => depUp(w, n)), ck('The image is redis:alpine', w => dep0(w, n).image === 'redis:alpine')],
}; });

day(60, 'Storage that survives', [{ k: 'devops', s: '3Gi', r: '1Gi' }, { k: 'nautilus', s: '5Gi', r: '2Gi' }], v => { const p = w => pod(w, 'pod-' + v.k), s = w => kg(w, 'Service', 'web-' + v.k); return {
  goal: 'When a pod dies, its files die too. Persistent storage survives. PV = a piece of disk. PVC = a ticket that asks for a piece of disk.',
  ticket: [`PersistentVolume pv-${v.k}: storageClassName manual, ${v.s}, ReadWriteOnce, hostPath /mnt/finance`, `PersistentVolumeClaim pvc-${v.k}: manual, request ${v.r}, ReadWriteOnce`, `Pod pod-${v.k}: container container-${v.k}, image nginx:latest, the claim mounted at /usr/share/nginx/html`, `NodePort service web-${v.k}, nodePort 30008`],
  yaml: `apiVersion: v1
kind: PersistentVolume
metadata:
  name: pv-${v.k}
spec:
  storageClassName: manual
  capacity:
    storage: ${v.s}
  accessModes:
    - ReadWriteOnce
  hostPath:
    path: /mnt/finance
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pvc-${v.k}
spec:
  storageClassName: manual
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: ${v.r}
---
apiVersion: v1
kind: Pod
metadata:
  name: pod-${v.k}
  labels:
    app: web-${v.k}
spec:
  volumes:
    - name: storage
      persistentVolumeClaim:
        claimName: pvc-${v.k}
  containers:
    - name: container-${v.k}
      image: nginx:latest
      volumeMounts:
        - name: storage
          mountPath: /usr/share/nginx/html
` + SVC('web-' + v.k, 'web-' + v.k, 30008), how: 'Four small things in a chain: the disk (PV), the ticket (PVC), the pod that uses the ticket, and the service in front. Follow the names: each one points to the one before.',
  ok: w => podUp(w, p(w)) && !!s(w), more: [st('Check the ticket.', 'STATUS must be Bound: the claim got its disk.', 'kubectl get pvc', ran(/kubectl get/))],
  checks: [ck('PV and PVC are right', w => { const a = kg(w, 'PersistentVolume', 'pv-' + v.k), b = kg(w, 'PersistentVolumeClaim', 'pvc-' + v.k); return a && b && (a.spec.capacity || {}).storage === v.s && ((b.spec.resources || {}).requests || {}).storage === v.r; }), ck('The pod uses the claim and runs', w => podUp(w, p(w)) && (p(w).spec.volumes || []).some(q => (q.persistentVolumeClaim || {}).claimName === 'pvc-' + v.k)), ck('The service opens 30008', w => s(w) && s(w).spec.ports[0].nodePort === 30008)],
}; });

day(61, 'Prepare something before the app starts', [{ n: 'ic-deploy-datacenter', t: 'Init Done - Welcome to xFusionCorp Industries', f: 'official' }, { n: 'ic-deploy-nautilus', t: 'Init Done - Ready', f: 'news' }], v => { const s = w => { const d = kg(w, 'Deployment', v.n); return d ? d.spec.template.spec : { containers: [] }; }; return {
  goal: 'An init container runs first, does one job, and ends. Only then does the main container start.',
  ticket: [`Create a deployment ${v.n}, 1 replica, label app: ${v.n}`, `Init container ic-msg, image ubuntu:latest: write "${v.t}" to /ic/${v.f}`, 'Main container ic-main, image ubuntu:latest: print that file every 5 seconds', 'Share an emptyDir volume ic-volume at /ic'],
  yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${v.n}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${v.n}
  template:
    metadata:
      labels:
        app: ${v.n}
    spec:
      volumes:
        - name: ic-volume
          emptyDir: {}
      initContainers:
        - name: ic-msg
          image: ubuntu:latest
          command: ["/bin/bash", "-c", "echo ${v.t} > /ic/${v.f}"]
          volumeMounts:
            - name: ic-volume
              mountPath: /ic
      containers:
        - name: ic-main
          image: ubuntu:latest
          command: ["/bin/bash", "-c", "while true; do cat /ic/${v.f}; sleep 5; done"]
          volumeMounts:
            - name: ic-volume
              mountPath: /ic
`, how: 'initContainers is a separate list next to containers, with the same number of spaces. Both containers mount the shared volume, so the message can pass from one to the other.',
  ok: w => depUp(w, v.n),
  checks: [ck('The deployment is running', w => depUp(w, v.n)), ck('The init container is there', w => (s(w).initContainers || []).some(c => c.name === 'ic-msg')), ck('The volume is shared', w => s(w).containers.length > 0 && [...(s(w).initContainers || []), ...s(w).containers].every(c => (c.volumeMounts || []).some(m => m.name === 'ic-volume' && m.mountPath === '/ic')))],
}; });

lab('day-62', 'kubernetes', 62, 'Keep a password in a secret', [{ s: 'media', n: 'secret-devops', p: '/opt/cluster' }, { s: 'news', n: 'secret-datacenter', p: '/opt/apps' }], v => { const T = w => txt(w, 'jumphost', '/home/thor/pod.yml'); return {
  goal: 'Passwords must not be in a YAML file that everybody can read. Kubernetes keeps them in a secret.',
  ticket: [`The file /opt/${v.s}.txt has a license number. Create a generic secret named ${v.s} from it`, `Create a pod ${v.n}, container secret-container-devops, image ubuntu:latest, running sleep 3600`, `Mount the secret at ${v.p}`],
  setup: w => put(w, 'jumphost', `/opt/${v.s}.txt`, '5ecur3\n'),
  steps: [
    st('Read the file.', 'This is the secret value.', `cat /opt/${v.s}.txt`),
    st('Create the secret from the file.', 'generic is the normal type of secret. The file name becomes the name of the value.', `kubectl create secret generic ${v.s} --from-file=/opt/${v.s}.txt`, w => !!kg(w, 'Secret', v.s)),
    st('Write the pod.', 'A secret is mounted like a volume. Every value becomes a file in that folder.', 'vi pod.yml', w => /secretName/.test(T(w)), file('pod.yml', `apiVersion: v1
kind: Pod
metadata:
  name: ${v.n}
spec:
  volumes:
    - name: secret-volume
      secret:
        secretName: ${v.s}
  containers:
    - name: secret-container-devops
      image: ubuntu:latest
      command: ["sleep", "3600"]
      volumeMounts:
        - name: secret-volume
          mountPath: ${v.p}
`)),
    st('Apply it.', 'If it hangs in ContainerCreating, the secret name is wrong.', 'kubectl apply -f pod.yml', w => podUp(w, pod(w, v.n))),
    getPods('Check it.', 'It must be Running.')],
  checks: [ck(`Secret ${v.s} exists`, w => kg(w, 'Secret', v.s)), ck('The pod runs and mounts it in the right place', w => podUp(w, pod(w, v.n)) && (pod(w, v.n).spec.volumes || []).some(q => (q.secret || {}).secretName === v.s) && (c0(w, v.n).volumeMounts || []).some(m => m.mountPath === v.p))],
}; });

day(65, 'Run Redis with a config map', [{ m: '2mb' }, { m: '4mb' }], v => ({
  goal: 'A ConfigMap keeps settings outside the app, so you can change them without a new image.',
  ticket: [`Create a config map my-redis-config with redis-config: maxmemory ${v.m}`, 'Create a deployment redis-deployment: 1 replica, image redis:alpine, container redis-container', 'Request 1 CPU, open port 6379', 'Mount an emptyDir volume "data" at /redis-master-data, and the config map as "redis-config" at /redis-master'],
  yaml: `apiVersion: v1
kind: ConfigMap
metadata:
  name: my-redis-config
data:
  redis-config: |
    maxmemory ${v.m}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis-deployment
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      volumes:
        - name: data
          emptyDir: {}
        - name: redis-config
          configMap:
            name: my-redis-config
      containers:
        - name: redis-container
          image: redis:alpine
          resources:
            requests:
              cpu: "1"
          ports:
            - containerPort: 6379
          volumeMounts:
            - name: data
              mountPath: /redis-master-data
            - name: redis-config
              mountPath: /redis-master
`, how: 'You know every part of this already: config map, deployment, two volumes, resources. A big YAML is only many small ones.',
  ok: w => depUp(w, 'redis-deployment'),
  checks: [ck('The config map has the setting', w => String(((kg(w, 'ConfigMap', 'my-redis-config') || {}).data || {})['redis-config'] || '').includes('maxmemory ' + v.m)), ck('Redis is running', w => depUp(w, 'redis-deployment')), ck('Both volumes are mounted', w => { const m = (dep0(w, 'redis-deployment').volumeMounts || []).map(q => q.mountPath); return m.includes('/redis-master-data') && m.includes('/redis-master'); })],
}));
})(typeof window !== 'undefined' ? window : globalThis);
