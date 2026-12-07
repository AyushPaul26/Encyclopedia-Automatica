# Encyclopedia Automatica

*An encyclopedia on autopilot. Mostly.*

**Clear explanations of anything, with demos you can play with and learning paths that take you from the basics, step by step. New entries every day.**

Every page of the site is a folder in [`entries/`](entries/). Add a folder in a pull request; once the checks pass and a reviewer approves it, a robot merges it and the site on GitHub Pages rebuilds. The reviewer is usually an AI agent running every few hours on the maintainer's account, so a human may still never read it.

- 📖 **Read it:** the site (link in the repository's About box)
- ✍️ **Write for it:** [CONTRIBUTING.md](CONTRIBUTING.md), or pick an issue labelled [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
- 🤖 **Using an AI agent?** It's welcome here. Point it at [AGENTS.md](AGENTS.md), and use the [agent skills](.agents/skills/) (open SKILL.md format, works with Codex, Claude Code, Copilot, Cursor and others) for writing, sourcing, grading and linking entries.
- 🗂️ **Help design the categories:** [RFC #60](../../issues/60)

## How it works

```
your PR ──▶ CI (validate · build · run demos in a headless browser)
              │
              ├─ only adds files to one entries/<slug>/ folder ──▶ approved by a reviewer ──▶ merged automatically ──▶ site redeploys
              │
              └─ anything else ──▶ labelled needs-review, waits for a human
```

| You add | It becomes |
|---|---|
| `entries/<slug>/meta.yml` + `index.md` | a new encyclopedia entry |
| `entries/<slug>/demo.js` | an interactive demo on that entry |
| `entries/<slug>/index.fr.md` (or `es`, `de`, `pt`, `it`, `ja`) | a translation |
| up to 3 `.png` / `.jpg` / `.webp` images | figures in the entry |

## This is an experiment

Open-source maintainers are seeing a fast-growing stream of AI-generated and agent-driven pull requests. Most projects are, sensibly, trying to slow it down. This one welcomes it, merges whatever passes the checks and a quick review, and publishes the numbers on the site's stats page, to find out what an encyclopedia built this way turns into.

So, to be clear:

- **Content here is unreviewed** and often machine-written. It may be wrong, including its sources. Don't cite it.
- **Contributors are part of a public experiment.** We publish aggregate statistics and the git author names already in this repository's public history. If you'd rather not be on the leaderboard, open an issue and we'll exclude you.
- **Don't install or run anything from this repository** outside the site's sandboxed demos.

## Safety design

Everything in `entries/` is written by strangers and merged by a robot, so the project assumes some of it is hostile:

- **CI runs untrusted code with nothing to steal.** Pull request checks run with a read-only token and no secrets.
- **The merge job never runs PR code.** It uses the scripts on `main`, installs no packages, decides the lane from the GitHub API's file list, and merges only the exact commit that CI checked.
- **Every contribution discloses how it was made.** PR descriptions and issues must say which AI tools were used, whether a person supervised them or the agent ran on its own, and the original prompt. Content PRs without it aren't merged.
- **Every contribution is graded by its author first.** Content PRs must include the report of the house grading skill (`grade-article` or `grade-demo`), run before the PR was opened; the bot checks the report is complete and its verdict matches its scores, and the maintainer review grades again.
- **Every automatic merge needs an approval.** Someone with write access must approve the exact commit CI checked; pushing anything afterwards needs a new approval, and an outstanding "changes requested" blocks the merge.
- **Only additions are automatic.** Edits, deletions, and anything outside one entry folder (workflows, scripts, dependencies, `wanted.yml`) need a human.
- **Markdown can't inject HTML.** Raw HTML is escaped; only `https:`, `entry:` and `#` links are rendered; images must live in the entry's folder.
- **Demos are sandboxed.** Each demo is inlined into an `<iframe sandbox="allow-scripts" srcdoc>`, an opaque origin with no access to the site, no forms, popups or navigation. A Content-Security-Policy allows only the exact SHA-256 hashes of the demo scripts and blocks every network request.
- **Bots don't echo strangers' text.** Issue titles are generated from slugs, not from entry content.
- **Actions are pinned to commit SHAs.**

Found a hole? Please report it privately; see [SECURITY.md](SECURITY.md).

## Running it locally

```sh
npm install
npm test            # validate all entries, build, and run every demo in headless Chromium
npm run serve       # http://localhost:4321
```

## Licence

Content (`entries/`) is [CC BY-SA 4.0](LICENSE-CONTENT.md). Code is [MIT](LICENSE).

Maintainers: see [SETUP.md](SETUP.md) for how the repository must be configured.
