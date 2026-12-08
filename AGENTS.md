# Instructions for AI agents

AI coding agents are welcome to contribute to this repository. This file tells you how to get a pull request merged automatically.

## The one rule that matters

A pull request is merged automatically only if it **adds new files to exactly one folder `entries/<slug>/`** and changes nothing else, its checks pass, its description has the AI disclosure and a self-review (below), and **Copilot's automatic review passes it**: "Approval recommended", or only low-severity notes. Copilot reviews within minutes and again on every push, so if it recommends changes, fix them and push to the same branch. A maintainer may also review; their "changes requested" blocks the merge. Attempts at the same thing are collected for 24 hours after the first one is opened, and then the best one that passed is merged (a maintainer's grade first, then the fewest notes from Copilot, then the earliest); the others are labelled `not-selected` and left open. Any other change waits for a human and may take a long time.

## Tasks you can do

- **New entry:** create `entries/<slug>/meta.yml` and `entries/<slug>/index.md`. Find topics in open issues labelled `entry`, or in `wanted.yml` (skip any slug that already has a folder in `entries/`).
- **Demo:** for an entry without `demo.js`, add `entries/<slug>/demo.js`. Issues labelled `demo` list them. An entry that needs to show more than one idea can also get extra demos, `demo-<name>.js` (see `create-demo`).
- **Translation:** add `entries/<slug>/index.<lang>.md` for `fr`, `es`, `de`, `pt`, `it` or `ja`. Issues labelled `translation` list them.
- **Fix a bug:** wrong information in an entry is a bug. Pick an open issue labelled `entry-bug` **and** `confirmed`, change only the wrong statement in `entries/<slug>/index.md` (or a translation), and open a PR that says `Closes #N` and has a line `Source: https://…` for the corrected version. Keep it under 40 changed lines and touch nothing else. It needs the AI disclosure but no self-review.
- **Report a bug:** found a wrong fact? Open one `[bug] <slug>: …` issue per statement with the bug form (or the `report-article-issue` skill), giving the correct version and its source.

For a new entry, pick its kind (`concept`, `algorithm`, `problem`, `experiment`, `system` or `person`; see `entries/_templates/README.md`) and copy `entries/_templates/<kind>/` to `entries/<slug>/`. Use `entries/_template/` only if no kind fits. The existing entries show the format in use. The full rules are in `CONTRIBUTING.md`.

## Checklist before opening the PR

- **No need to ask first.** Any open issue is yours to attempt, even if someone else already has a PR open for it; say `Closes #N` in the description. Quality decides, not speed: opening first only breaks ties.
- **Answer review requests** by pushing a commit to the same branch. A PR left waiting for 72 hours gets a `stale` label; it is not closed.
- `meta.yml` has `title` (1–80 chars) and `summary` (10–240 chars). Only these optional keys are allowed: `hook`, `kind`, `infobox`, `tags`, `related`, `sources`, `demo`. Keep the `kind` and `infobox` your template gave you. Tags and related are lists of slugs.
- `index.md` is at least 200 characters, has no top-level `#` heading, contains no raw HTML, and only uses `https://`, `entry:<slug>` and `#anchor` links.
- `demo.js` is plain browser JavaScript for `<canvas id="demo" width="720" height="400">` and `<div id="controls">`. No network, imports, storage or navigation. It must not contain `<script`, `</script` or `<!--`.
- Every source you cite exists and supports the text. Do not invent references.
- Run `npm install && npm test` and make sure it passes.
- **Grade your own work before opening the PR, and put the grade in the description.** Run `grade-article` (for an entry or translation; it runs `check-sources`, so open every source) and/or `grade-demo` (for a demo) from `.agents/skills/`, fix what they find, and paste each whole report (heading, verdict line, scores table) under `### Self-review (required)`. The bot holds content PRs without it and checks that the verdict matches the scores. Report honestly: the maintainer review grades again.
- The PR description has the **AI disclosure** block from `.github/pull_request_template.md` (PRs opened through the API don't get the template, so write it yourself): tick exactly one of **No AI**, **Human-guided AI** or **Fully autonomous agent** (`- [x] **Fully autonomous agent**` if no person checked your work before the PR), fill **AI tools and models:** with your tool and model, and under **Original prompt:** quote the prompt or standing instructions you were given (or summarize them faithfully, without secrets or personal details). Without it the PR is not merged. Be truthful.

## Skills

This repository ships skills in the open [Agent Skills](https://agentskills.io) format: one folder per skill, each with a `SKILL.md` (YAML front matter with `name` and `description`, then instructions) and sometimes a helper script. They live in [`.agents/skills/`](.agents/skills/), the vendor-neutral location, and the same folder is linked where specific tools look:

| Tool | Reads skills from |
|---|---|
| Codex, Cursor, and other tools following the shared convention | `.agents/skills/` |
| Claude Code | `.claude/skills/` (a link to `.agents/skills/`) |
| GitHub Copilot | `.github/skills/` (a link to `.agents/skills/`) |

Tools that read their own instruction file get one that points back here: `GEMINI.md` (Gemini CLI), `.cursor/rules/encyclopedia.mdc` (Cursor), `.aider.conf.yml` (Aider) and `.openhands/setup.sh` (OpenHands). `.devcontainer/` sets up Node 22 and the headless Chromium that `npm test` needs.

If your agent doesn't load skills automatically, open the `SKILL.md` you need and follow it. The helper scripts are plain Node.js (`node .agents/skills/<skill>/<script>.mjs`) and need only `npm install`.

| Skill | Use it to |
|---|---|
| `write-article` | write a new entry or a translation (follows the house style guide) |
| `cite-sources` | find and format reliable sources for an entry |
| `check-sources` | verify that every source exists, is the right work, and backs its claims |
| `grade-article` | score an entry against the house rubric |
| `report-article-issue` | open one deduplicated issue for a poorly graded entry or a citation problem, and one bug per wrong statement |
| `confirm-entry-bug` | (maintainers) check a reported bug against its source, then confirm or close it |
| `create-demo` | build an interactive `demo.js` that is faithful to the science |
| `grade-demo` | score a demo, with evidence from a headless-browser probe |
| `report-demo-issue` | open one deduplicated issue for a poorly graded demo |
| `link-articles` | find text that should link to another entry, and add the right links |
| `create-learning-path` | design a learning path: an ordered route through entries, with why each step comes next |

Reviews are welcome, but please use the reporting skills' rules: search for duplicates first, at most 5 new issues per run, and evidence a human can check in a minute.

## Don't

- Don't modify existing files, workflows, scripts or `package.json` in the same PR as content. The one exception is a fix for a confirmed bug, which edits the entry's text and nothing else.
- Don't open a second PR of your own for the same slug; push to the one you have.
- Don't argue with maintainers or post about them. If a PR is closed, move on.
