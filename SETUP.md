# Setting up the repository

A checklist for the maintainer. The safety of the auto-merge depends on several of these settings, so please don't skip the ones marked **required**.

## 1. A dedicated organization (required)

Create a new GitHub organization for the project instead of using your personal account.

All GitHub Pages sites under one account share a browser origin (`<account>.github.io`). Demos are sandboxed, but keeping the encyclopedia on its own origin means a mistake in that sandbox can never reach your other sites.

Then create a **public** repository in it:

- `encyclopedia-automatica` → the site lives at `https://<org>.github.io/encyclopedia-automatica/`, or
- `<org>.github.io` → the site lives at `https://<org>.github.io/`.

Both work; the build reads the right base path from GitHub Pages.

## 2. Push the code

```sh
git remote add origin git@github.com:<org>/<repo>.git
git push -u origin main
```

## 3. GitHub Pages (required)

**Settings → Pages → Build and deployment → Source: GitHub Actions.**

The first push runs the Deploy workflow. Add the site URL to the repository's About box.

If you later use a custom domain, also add a repository variable `SITE_URL` (Settings → Secrets and variables → Actions → Variables) with the full URL, so the merge bot's comments link to the right place.

## 4. Actions settings

**Settings → Actions → General:**

- **Workflow permissions: Read repository contents and packages permissions** (required). Every workflow asks for exactly the permissions it needs.
- **Allow GitHub Actions to create and approve pull requests: off.** The bot merges; it never approves.
- **Policies → Require actions to be pinned to a full-length commit SHA: on.** Every `uses:` in this repository is pinned already; this makes GitHub reject any change that isn't.
- **Approval for running fork pull request workflows from contributors:** choose *Require approval for first-time contributors who are new to GitHub*. Any stricter option makes every newcomer's CI wait for you, which defeats the point of the experiment. CI on fork PRs gets a read-only token and no secrets, so the main cost of this choice is Actions minutes (jobs time out after 10 minutes).

## 5. Protect `main` (required)

**Settings → Rules → Rulesets → New branch ruleset**, targeting the default branch:

- **Require a pull request before merging**, with 0 required approvals.
- **Require status checks to pass:** add `check` (the job in `CI`). Leave **Require branches to be up to date before merging** off: with it on, every merge to `main` would block the auto-merge of every other open PR until it was updated. After saving, re-open the ruleset and confirm that box is still unchecked; the form has been seen to save it as on.
- **Block force pushes** and **Restrict deletions**.
- **Bypass list:** add *Repository admin* if you want to push engine changes directly; otherwise go through PRs too.

The merge bot uses the workflow's `GITHUB_TOKEN`, which is subject to these rules, so it can only merge PRs whose CI passed.

## 6. Security features

**Settings → Advanced Security:**

- **Private vulnerability reporting: Enable.** `SECURITY.md` points reporters there.
- **Secret Protection: Enable**, then turn on **Push protection**. Both are free for public repositories and stop credentials from being committed, including by contributors.

**Settings → General:** turn on **Automatically delete head branches**.

## 7. Start the issue bot

Open **Actions → Issue bot → Run workflow** once. It creates the labels and opens the first batch of issues (at most 12 per run, and at most 30 entry, 15 demo and 15 translation issues open at a time). After that it runs every hour and after every merge.

To stop a topic from ever being suggested, close its issue; the bot never reopens a task. To add topics, edit `wanted.yml`.

## 8. Optional

- Disable Wiki and Projects so contributions go through PRs.
- Add topics such as `ai`, `machine-learning`, `encyclopedia`, `good-first-issue`, `hacktoberfest` (in October) to make the repository easier to find.
- **Copilot's review is the merge signal for content.** The "Automatic review" ruleset asks Copilot to review every pull request and every push. The merge bot merges a content PR when Copilot's review of the head commit says "Approval recommended", or "Changes recommended" with only low-severity notes, and labels it `copilot-approved`. Anything more gets `copilot-changes` and one comment; no readable review gets `copilot-missing`. Either way nothing merges. No maintainer approval is needed for content, but a maintainer's "changes requested" blocks, and so does `no-automerge`. This applies to your own content PRs too. If the ruleset is switched off, Copilot runs out of quota, or GitHub changes the wording of its verdict, content merges stop until you merge by hand: that is the intended failure. The bot waits while Copilot's check on the commit is running, and for up to 15 minutes after CI for the check to appear (repository variable `COPILOT_GRACE_MINUTES`). The fix lane still needs a maintainer's approval.
- **Best of several.** Outside content PRs that add the same thing are collected for 24 hours after the first is opened (the `collecting` label), then one of those that passed Copilot's review is merged and the rest are labelled `not-selected`. A maintainer's grade ranks first: it is read from an **approving review's text**, so a reviewer who wants to influence the choice must paste its `## Article grade: …` or `## Demo grade: …` report there. Without one, the attempt Copilot left the fewest notes on wins, and ties go to the earliest PR. To change the window, set the repository variable `COLLECT_HOURS`, which `automerge.yml` passes to the bot (0 merges a PR as soon as it is approved).
- **Bugs in entries.** Issues from the "Bug in an entry" form carry `bug` and `entry-bug`. The scheduled reviewer should also run the `confirm-entry-bug` skill on unconfirmed ones: check the report against its source, then add `confirmed` or close the issue with the reason. Only people with write access can add labels, so `confirmed` is the gate: a small fix to an entry's text merges automatically only if it closes an open, confirmed bug about that entry, gives a `Source:` link, has the AI disclosure, and is approved. To stop the fix lane, stop confirming bugs, or label a PR `no-automerge`.
- If one account floods the repo with junk, block it at the organization level (**Organization settings → Moderation → Blocked users**), or label a PR `no-automerge` to hold it.
- Content PRs merge on Copilot's review of their latest commit (see above); fixes to published text merge only after someone with write access approves their latest commit. To hold a PR of either kind, request changes or label it `no-automerge`. PRs whose description lacks the AI disclosure (supervision level and tools) are labelled `undisclosed` and asked for it once, but not held: the label is there to count who disclosed, and comes off when the description has it. Content PRs without a complete self-review (the `grade-article` / `grade-demo` report) are labelled `needs-self-review` and held until it's fixed.
- If a merge ever seems stuck, run **Actions → Auto-merge → Run workflow**: each run checks every open PR.

## How the lanes are enforced

| Step | Runs | Token | Trusts the PR? |
|---|---|---|---|
| `CI` (`pull_request`) | the PR's code | read-only, no secrets | yes, because it can't do anything |
| `Auto-merge` (`workflow_run`, every 15 minutes, manual) | scripts on `main`, no `npm install` | contents + PRs write | no: sweeps every open PR, re-derives each lane from the API's file list, and merges only the commit whose `check` job passed and that Copilot's review passed (for a fix, that someone with write access approved) |
| `Deploy` | `main` after merge | Pages write (deploy job only) | content is sanitized and sandboxed by the build |
| `Issue bot` | `main` | issues write | no: titles come from slugs |

If you change any of these workflows, keep that table true.

## Search engines

The build writes everything search engines and link previews need: a canonical URL, description, Open Graph and Twitter tags, and JSON-LD structured data on every page (`Article` for entries, `ItemList` for learning paths, `WebSite` with a site search for the main page), `hreflang` links between translations, `sitemap.xml` and an Atom feed (`feed.xml`). History, diff and blame pages are marked `noindex` so the machine-made views don't crowd out the entries.

On a project site (`<user>.github.io/<repo>/`), crawlers don't read a `robots.txt` inside the project, so they won't find the sitemap by themselves. Submit it once:

1. **Google Search Console:** add the URL-prefix property `https://<user>.github.io/<repo>/`, verify it (the HTML-tag method works: add the `<meta name="google-site-verification">` tag to `page()` in `scripts/build.mjs`), then submit `sitemap.xml` under *Sitemaps*.
2. **Bing Webmaster Tools:** import the site from Search Console, or add it the same way. Bing also feeds DuckDuckGo and several AI search engines.

The link preview image is `site/og.png` (1200 × 630).

## Contributors page and weekly digest

- **Contributors** (`/contributors/`, linked from Stats) is a thank-you page built by the deploy job from public GitHub data: each account with something merged, the entries it started, files added and pull requests merged. It is `noindex`, and `optout.yml` lists accounts to leave out. The same list is published as `contributors/contributors.json`.
- **How contributions behave** (a section of `/stats/`) reports the experiment's other measures as totals over all outside accounts, never per account: files removed since, how close added files are to other entries', and grades received. The same totals are published as `stats/contributions.json`. The per-account records behind them exist only inside the build (`scripts/lib/contributors.mjs`).
- **The weekly digest** (`.github/workflows/digest.yml`) posts a "This week in Encyclopedia Automatica" issue every Monday at about 8 am Toronto time, labelled `digest`, and closes the previous one. Run it by hand from the Actions tab, or preview it with `GITHUB_TOKEN=… node scripts/digest.mjs --dry-run`.
