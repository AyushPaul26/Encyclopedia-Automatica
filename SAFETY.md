# Safety design

Everything in `entries/` is written by strangers and merged by a robot, so the project assumes some of it is hostile:

- **CI runs untrusted code with nothing to steal.** Pull request checks run with a read-only token and no secrets.
- **The merge job never runs PR code.** It uses the scripts on `main`, installs no packages, decides the lane from the GitHub API's file list, and merges only the exact commit that CI checked.
- **Every contribution is asked how it was made.** PR descriptions and issue forms ask which AI tools were used and whether a person supervised them or the agent ran on its own. Answering is voluntary: a PR without the answer is labelled `undisclosed` and reviewed like any other, so what gets published never depends on what a contributor says about themselves.
- **Every contribution is graded by its author first.** Content PRs must include the report of the house grading skill (`grade-article` or `grade-demo`), run before the PR was opened; the bot checks the report is complete and its verdict matches its scores, and a maintainer review may grade again.
- **Every automatic merge needs a reviewer's yes on the exact commit CI checked.** For new content, that is GitHub Copilot's automatic review: "Approval recommended", or nothing above a low-severity note. The bot only trusts a review from Copilot's own bot account, and a review it can't read counts as no. A maintainer's "changes requested" blocks the merge. For fixes to published text, someone with write access must approve. Pushing anything afterwards needs a new review.
- **Automatic changes are narrow.** The content lane only adds files to one entry folder. The fix lane only modifies an entry's article or its translations, at most 40 changed lines, and only for an open bug that a maintainer review confirmed and that the pull request closes. Deletions, renames, metadata, demos, images and anything outside one entry folder (workflows, scripts, dependencies, `wanted.yml`) need a human.
- **Markdown can't inject HTML.** Raw HTML is escaped; only `https:`, `entry:` and `#` links are rendered; images must live in the entry's folder.
- **Demos are sandboxed.** Each demo is inlined into an `<iframe sandbox="allow-scripts" srcdoc>`, an opaque origin with no access to the site, no forms, popups or navigation. A Content-Security-Policy allows only the exact SHA-256 hashes of the demo scripts and blocks every network request.
- **Bots don't echo strangers' text.** Issue titles are generated from slugs, not from entry content.
- **Actions are pinned to commit SHAs.**

Found a hole? Please report it privately; see [SECURITY.md](SECURITY.md).
