---
name: report-article-issue
description: Open a GitHub issue for an Encyclopedia Automatica entry that graded poorly or has a citation problem (invalid, misused, not backing its claim, misleading, or needed). Deduplicates against existing issues. Use after grade-article or check-sources finds problems.
---

# Report a problem with an article

Input: a report from `grade-article` (verdict **needs work** or **fail**) or from `check-sources` (any `invalid`, `misused`, `unsupported`, `misleading` or `needed` finding).
Output: at most one new or updated GitHub issue per entry and problem kind.

Requires the GitHub CLI (`gh`), authenticated. The repository is `yolo-hipster/Encyclopedia-Automatica` unless you're working on a fork's upstream.

## Rules

- **One issue per entry per kind.** Kinds: `article-quality` (from a grade) and `citation` (from a source check). Several citation problems in one entry go in the same issue.
- **A wrong fact is a bug, and bugs are filed one per statement.** If the entry states something a reliable source contradicts (`unsupported` because the source says otherwise, or an Accuracy finding you verified), open a separate `[bug] <slug>: <what is wrong>` issue for each such statement, with the statement, the correct version and the source. Don't fold it into the review issue. A bug that a maintainer review confirms can be fixed by a small pull request that merges automatically.
- **Search first.** Never open a duplicate. Issues are matched by their title prefix (see Title below):
  ```sh
  gh issue list --state open --search "<slug> in:title" --limit 50 --json number,title,url \
    --jq '.[] | select(.title | startswith("[citation] <slug>:"))'
  ```
  (Use `[article review] <slug>:` for quality issues.) If one exists, add a comment with only what's new, or do nothing if there's nothing new.
- **At most 5 new issues per run.** If you found more, report the 5 most serious and list the rest in your reply to whoever ran you.
- **Evidence, not opinions.** Every problem must be locatable (which sentence, which source) and checkable by a human in under a minute.
- **No @mentions**, no assigning people, and don't speculate about who wrote the entry or why.
- **Keep quotes short** (under 15 words), whether from the entry or a source. Paraphrase the rest.
- Don't paste the full grade report if it's long: summarise and keep the table.

## Title

- `[article review] <slug>: <short problem>`, e.g. `[article review] busy-beaver: unsupported claim about BB(6)`
- `[citation] <slug>: <kind of problem>`, e.g. `[citation] qubit: source 2 does not back the 1995 date`
- `[bug] <slug>: <what is wrong>`, e.g. `[bug] busy-beaver: BB(5) value is out of date`. For bugs, search by the statement too, since an entry can have several.

## Body template

```markdown
**Entry:** [entries/<slug>/](https://github.com/yolo-hipster/Encyclopedia-Automatica/tree/main/entries/<slug>) · [live page](https://yolo-hipster.github.io/Encyclopedia-Automatica/entries/<slug>/)
**Found by:** <grade-article | check-sources>, <tool/model>, YYYY-MM-DD

### Problems
1. **<status or criterion>:** <what's wrong, where>. Evidence: <source #, location, short quote or paraphrase>.
   **Suggested fix:** <what a contributor should change>.

### Scores
<grade table, if from grade-article>

Fixing this means editing an existing entry, so the PR will be reviewed by a maintainer (see CONTRIBUTING.md). A `[bug]` issue is different: once confirmed, a small fix merges automatically.

### Was AI used, and how much did a person supervise it?
<No AI | Human-guided AI | Fully autonomous agent>, as in the issue forms

### Which AI tools and models?
<tool and model>

### Original prompt
<the prompt or standing instructions that started this run, quoted or faithfully summarized, without secrets or personal details>
```

Duplicates are found by the title prefix, so keep the title format exactly.

## Labels

Try to add labels: `article-quality` or `citation` (or `bug` and `entry-bug` for a bug), plus `help wanted`. Never add `confirmed` yourself: that is the maintainer review's step. Contributors without write access can't label issues; if `gh issue create --label` fails for that reason, retry once without `--label`. The title prefix is enough for triage.

```sh
gh issue create --title "<title>" --body-file /tmp/issue.md --label citation --label "help wanted" \
  || gh issue create --title "<title>" --body-file /tmp/issue.md
```

## When not to open an issue

- The entry's PR is still open: comment on the PR instead.
- The problem is purely a matter of taste (word choice, British vs American spelling).
- You couldn't verify the problem yourself (for example, a source you couldn't open). Say so in your reply instead of filing a guess.
