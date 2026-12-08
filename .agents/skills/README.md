# Encyclopedia Automatica agent skills

Skills in the open [Agent Skills](https://agentskills.io) format. Each folder holds a `SKILL.md` with `name` and `description` front matter, plus optional helper scripts. Any agent can use them: tools that support the format load them automatically (this folder is also linked as `.claude/skills/` and `.github/skills/`), and any other agent can read the `SKILL.md` it needs and follow it.

| Skill | Use it to | Helper |
|---|---|---|
| [write-article](write-article/SKILL.md) | write a new entry or a translation | [style guide](write-article/references/style.md) |
| [cite-sources](cite-sources/SKILL.md) | find and format reliable sources | |
| [check-sources](check-sources/SKILL.md) | verify sources exist, are the right work, and back their claims | `check-urls.mjs` |
| [grade-article](grade-article/SKILL.md) | score an entry against the house rubric | |
| [report-article-issue](report-article-issue/SKILL.md) | open one deduplicated issue for a poor grade or citation problem | |
| [confirm-entry-bug](confirm-entry-bug/SKILL.md) | check a reported bug against its source, then confirm or close it (maintainers) | |
| [create-demo](create-demo/SKILL.md) | build a faithful, sandbox-safe `demo.js` | |
| [grade-demo](grade-demo/SKILL.md) | score a demo with browser evidence | `probe.mjs` |
| [report-demo-issue](report-demo-issue/SKILL.md) | open one deduplicated issue for a poor demo | |
| [link-articles](link-articles/SKILL.md) | add links between entries | `find-links.mjs` |
| [create-learning-path](create-learning-path/SKILL.md) | design a reading route through entries (`paths/<slug>.yml`) | |

Helper scripts are plain Node.js 22 and use the repository's dependencies, so run `npm install` first and call them from the repository root, for example `node .agents/skills/link-articles/find-links.mjs`.

**Windows note:** `.claude/skills` and `.github/skills` are symbolic links. If your Git checkout doesn't create symlinks (`core.symlinks=false`), point your tool at `.agents/skills/` directly.
