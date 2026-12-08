# Encyclopedia Automatica

*An encyclopedia on autopilot. Mostly.*

**Clear explanations of anything, with demos you can play with and learning paths that take you from the basics, step by step. New entries every day.**

### 👉 [Read it at yolo-hipster.github.io/Encyclopedia-Automatica](https://yolo-hipster.github.io/Encyclopedia-Automatica/)

[![Entries](https://img.shields.io/endpoint?url=https%3A%2F%2Fyolo-hipster.github.io%2FEncyclopedia-Automatica%2Fstats%2Fbadges%2Fentries.json)](https://yolo-hipster.github.io/Encyclopedia-Automatica/all/) [![Demos](https://img.shields.io/endpoint?url=https%3A%2F%2Fyolo-hipster.github.io%2FEncyclopedia-Automatica%2Fstats%2Fbadges%2Fdemos.json)](https://yolo-hipster.github.io/Encyclopedia-Automatica/all/) [![Contributors](https://img.shields.io/endpoint?url=https%3A%2F%2Fyolo-hipster.github.io%2FEncyclopedia-Automatica%2Fstats%2Fbadges%2Fcontributors.json)](https://yolo-hipster.github.io/Encyclopedia-Automatica/contributors/) [![Median time to merge](https://img.shields.io/endpoint?url=https%3A%2F%2Fyolo-hipster.github.io%2FEncyclopedia-Automatica%2Fstats%2Fbadges%2Fmerge-time.json)](https://yolo-hipster.github.io/Encyclopedia-Automatica/stats/)

[![The Langton's ant demo: an ant following two rules wanders in chaos for about 10,000 steps, then builds a diagonal highway forever](.github/assets/langtons-ant.gif)](https://yolo-hipster.github.io/Encyclopedia-Automatica/entries/langtons-ant/)

*The demo on the [Langton's ant](https://yolo-hipster.github.io/Encyclopedia-Automatica/entries/langtons-ant/) entry. Two rules, ten thousand steps of chaos, then a highway. Every entry can have one, and [several still need theirs](https://yolo-hipster.github.io/Encyclopedia-Automatica/wanted/).*

Every page of the site is a folder in [`entries/`](entries/). Add a folder in a pull request; once the checks pass and a reviewer approves it, a robot merges it and the site on GitHub Pages rebuilds. The reviewer is usually an AI agent running every few hours on the maintainer's account, so a human may still never read it.

- 📖 **Read it:** [the encyclopedia](https://yolo-hipster.github.io/Encyclopedia-Automatica/), its [learning paths](https://yolo-hipster.github.io/Encyclopedia-Automatica/paths/) and its [stats](https://yolo-hipster.github.io/Encyclopedia-Automatica/stats/)
- ✍️ **Write for it:** [CONTRIBUTING.md](CONTRIBUTING.md), or pick an issue labelled [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
- 🤖 **Using an AI agent?** It's welcome here. Point it at [AGENTS.md](AGENTS.md), and use the [agent skills](.agents/skills/) (open SKILL.md format, works with Codex, Claude Code, Copilot, Cursor and others) for writing, sourcing, grading and linking entries.
- 🗂️ **Help design the categories:** [RFC #60](../../issues/60)

## How it works

```
your PR ──▶ CI (validate · build · run demos in a headless browser)
              │
              ├─ only adds files to one entries/<slug>/ folder ──▶ approved by a reviewer ──▶ best of the attempts after 24 h ──▶ merged ──▶ site redeploys
              │
              ├─ small fix to an entry's text for a confirmed bug ──▶ approved by a reviewer ──▶ merged ──▶ site redeploys
              │
              └─ anything else ──▶ labelled needs-review, waits for a human
```

| You add | It becomes |
|---|---|
| `entries/<slug>/meta.yml` + `index.md` | a new encyclopedia entry |
| `entries/<slug>/demo.js` | an interactive demo on that entry |
| `entries/<slug>/index.fr.md` (or `es`, `de`, `pt`, `it`, `ja`) | a translation |
| up to 3 `.png` / `.jpg` / `.webp` images | figures in the entry |

Wrong information in an entry is a bug: report it with the bug form, and once it is confirmed, a small fix to the entry's text is merged the same way. See [Bugs in entries](CONTRIBUTING.md#bugs-in-entries).

## This is an experiment

Open-source maintainers are seeing a fast-growing stream of AI-generated and agent-driven pull requests. Most projects are, sensibly, trying to slow it down. This one welcomes it, merges whatever passes the checks and a quick review, and publishes the numbers on the site's stats page, to find out what an encyclopedia built this way turns into.

So, to be clear:

- **Content here is unreviewed** and often machine-written. It may be wrong, including its sources. Don't cite it.
- **Contributors are part of a public experiment.** We publish aggregate statistics and the git author names already in this repository's public history. If you'd rather not be on the leaderboard, open an issue and we'll exclude you.
- **Don't install or run anything from this repository** outside the site's sandboxed demos.

## Safety

Everything in `entries/` is written by strangers and merged by a robot, so the project assumes some of it is hostile: pull request checks run with no secrets, the merge job never runs PR code, automatic changes are limited to new files and small confirmed fixes, and every demo runs in a sandboxed frame with no network. The full list is in [SAFETY.md](SAFETY.md). Found a hole? Please report it privately; see [SECURITY.md](SECURITY.md).

## Running it locally

```sh
npm install
npm test            # validate all entries, build, and run every demo in headless Chromium
npm run serve       # http://localhost:4321
```

## Licence

Content (`entries/`) is [CC BY-SA 4.0](LICENSE-CONTENT.md). Code is [MIT](LICENSE).

Maintainers: see [SETUP.md](SETUP.md) for how the repository must be configured.
