# Day by Day DevOps

Learn DevOps from zero, then solve the 100 Days of DevOps challenge yourself.
Linux, Git, Docker, Kubernetes, Jenkins, Ansible and Terraform, with a practice terminal in the browser.

It is a plain website: no server, no account, no build step. Open `index.html`, or put it on GitHub Pages.

## Put it on GitHub Pages

1. Create an empty repository on GitHub, for example `devops-days`.
2. In this folder:

   ```sh
   git init -b main
   git add .
   git commit -m "first version"
   git remote add origin https://github.com/YOUR-NAME/devops-days.git
   git push -u origin main
   ```

3. On GitHub: Settings > Pages > Source "Deploy from a branch" > `main` and `/ (root)` > Save.
4. After a minute it is at `https://YOUR-NAME.github.io/devops-days/`.

## Files

| File | What is inside |
|---|---|
| `content.js` | Texts, word lists, quizzes, command dictionary, error help |
| `labs/` | The hands-on labs |
| `sim.js`, `tools.js` | The simulated servers and tools |
| `terminal.js`, `app.js`, `style.css` | The website |
| `data.js` | The 100 day guides, made by `build.js` |

After a change to a lab, run `node tests/labs.test.js`. It solves every lab and tells you if one is broken.
# Devops-days
