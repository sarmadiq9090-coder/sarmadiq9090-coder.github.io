# CLAUDE.md — FastKiwi website (fastkiwi.app)

## Owner & workflow (shared rules, same in every repo)

Owner: Sarmad (`sarmadiq9090-coder`). Writes Arabic, is not technical in English, and works only
through Claude sessions, with no fixed computer.

- Reply to the owner in Arabic. Keep code, identifiers, commit messages and PR titles in English,
  and give PR bodies an Arabic summary first.
- Never push to the default branch. Work on `claude/<topic>`, open a PR, and let the owner merge
  unless they explicitly say "ادمج" (merge).
- One Claude session per repository at a time. Before starting, check open PRs and recently pushed
  `claude/*` branches. If another session is active, coordinate through it instead of editing the
  same files.
- The owner has no fixed computer: never ask them to keep files, keys or tools on a PC. Use GitHub
  (Environments/secrets, Codespaces) or their password manager.
- **Daily release train (D-035, D-047).** Each app ships once a week on its day at 09:00 Asia/Baghdad:
  Sat InstaFind, Sun Remember Me, Mon Lemon, Tue InstaWords, Wed InstaConvert (only when complete),
  Thu QA, Fri rest. ALL of an app's finished, green features merge together on its day (D-032/D-034);
  nothing is merged on other days. An app not ready on its day rolls to the same day next week; its
  Store update ships the same day as the release. The site (fastkiwi.app) is exempt: it publishes
  when green (D-046). A critical security fix may go early with the owner's explicit approval.
- **One GitHub writer (D-040, core/GITHUB-SAFETY.md in the brain).** Only the manager session pushes,
  opens PRs, comments, merges or dispatches workflows; other sessions work locally and report to the
  manager. Serial writes >=2 s apart, <=15 per hour, <=150 per day, <=3 new PRs per repo per day, <=2
  workflow_dispatch per repo per day, 1 rerun max. On any 403/429/abuse/CAPTCHA signal: stop all
  writes and tell the owner.
- **Closed source (D-051, 2026-11-09).** FastKiwi apps are proprietary (free to use; pricing
  undecided). Don't add "open source"/MIT wording; keep third-party notices. Code published before
  2026-11-09 stays under its MIT licence. **Exception (D-076): Scan Kiwi (Android, `scan-kiwi/`,
  `ar/scan-kiwi/`) is open source under Apache-2.0**; its pages, cards and downloads entry say so. **Remember Me for Android** (`remember-me-android/`,
  `ar/remember-me-android/`, D-079) is open source under Apache-2.0 too; Remember Me for Windows stays proprietary.
- **Mirror.** `.github/workflows/mirror.yml` pushes main, tags and claude/* daily to GitLab
  (`fastkiwi1/fastkiwi-site`), no force, no prune; it skips until the owner adds the `GITLAB_DEPLOY_KEY` secret.
- Things only the owner can do: repo settings, deleting branches or repos, money decisions, secrets,
  merging. Ask, and give exact click-by-click steps in Arabic.
- Don't enable features that write to third-party systems, or anything security-sensitive, without
  the owner's explicit approval.
- Commit only your own files (`git add <paths>`).
- Commit trailer: `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`
  and `Claude-Session: https://claude.ai/code/session_01H59LCK6b45r38j6yGz7oef`.

## What this is

The FastKiwi home site, https://fastkiwi.app/, a static site (plain HTML/CSS/JS, no build step)
served by GitHub Pages straight from `main` of this repo. Every project repo with Pages turned on
also appears at `https://fastkiwi.app/<repo>/` (e.g. `/arabic-file-search/`, `/Remember-Me/`).
Pages here: home (`index.html`, `ar/`, `en/`; hero + three section stickers only), the "scrapbook" pages
(`fk.css`, `fk.js`): `windows/`, `phone/`, `games/`, `apps/<id>/` and `game-localizations/` (each also under `ar/`), `lemon/`, `releases/` (What's new + Atom feeds),
`privacy/`, `support/` (contact, what to include, FAQ), `downloads/`, `store/` (Store, direct download and winget per app),
`scan-kiwi/`, `remember-me-android/` (the long app pages that `apps/<id>/` link as "Full page") and `404.html`, all in the same
look: the text pages and long app pages keep their own markup and ids inside `main.fk-doc` (styled at the end of `fk.css`).
`instawords/` (synced from tafket) and `tools/` keep the old `style.css`. Details: [README.md](README.md).

Site rule (README): visitors stay on fastkiwi.app for every action. The only links to github.com
are explicit, labelled GitHub buttons (`data-github`, text containing "GitHub") and direct
release-asset downloads. The one other off-site link is the official Microsoft Store badge
(`data-store`) for an app that `data/apps.json` marks live in the Store.
One exception to "no third-party requests": on `games/requests/`, `ar/games/requests/`, `games/rate/`, `ar/games/rate/`, `games/report-line/` and `ar/games/report-line/` the visitor's own submit POSTs once to FastKiwi's Google Form (never on load; the pages link nowhere off-site). The rating page (noindex, opened by Arrabha Library with `?id=&v=`) sends only `@rate|<id>|<version>|<stars>|<reason>` in the game-name field and no note. The report-line page (noindex, opened by Arrabha Library with `?id=&v=&l=&r=`) sends only `@line|<id>|<version>|<line id>|<reason>` (never the line's text), plus, only when the address's fragment carries a player's suggested correction (Arrabha Library 1.3.0, `#sv=1&b=&w=&s=`, read by `game-line-suggest.js`), the note `@sg|1|<line id>|<base>|<why>|<text>` that the page first shows as text, says is public, and lets him edit or remove. `game-requests.yml` rebuilds `data/game-requests.json` (rating and line-report rows excluded; damped: bursts count once, a per-day cap per name, a minimum count, a link/contact/deny-list filter in `tools/request-denylist.txt`), `data/ratings.json`, `data/line-reports.json` (line reports: bursts once, per-line and per-game daily caps, 200 lines per game) and `data/line-suggestions.json` (the suggested corrections, PUBLIC: checked again with `game-line-suggest.js`, at most 3 per line, minus `tools/suggestion-blocklist.txt`, hashes made by `node tools/sync-game-requests.mjs --block <id> <version> <line> <n> --suggestions <published copy>`; a push of that file runs the sync at once) from the form's published CSV every 6 hours, and publishes them on the unprotected branch `game-data` (one parentless bot commit, data only; never main). The requests pages, Arrabha Library and Arrabha read `https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/game-data/data/<file>` first (the requests pages' only load-time request off fastkiwi.app) and the frozen copy on main when that fails. The counts stay spoofable in principle (no server); the damping only makes it slow.

## Build and test

No build. Node >= 22, npm; Playwright 1.63.0 (devDependency).

```sh
npm ci && npx playwright install chromium
npm test              # tools unit tests + browser QA of every page (screenshots in tests/output/)
npm run test:quick    # the same without screenshots
npm run test:tools    # feed generator, InstaWords fallback updater, data/apps.json schema
npm run test:live     # checks the live site with the real GitHub API
npm run serve         # local server on port 8765
```

No lint script.

## CI (.github/workflows), all ubuntu-latest

- `site-qa.yml` (every push and PR): `npm run test:tools` + `node tests/qa.mjs`.
- `live-check.yml` (Mondays 04:17 UTC, manual): checks https://fastkiwi.app; on failure opens or
  updates the issue "Live site check failed", and closes it when a later run passes.
- main is protected (ruleset: pull request + required check `qa`; a PR opened by a workflow's token gets no checks). No workflow
  pushes main or opens a PR (`tests/workflows.test.mjs`): generated data goes to its own branch, generated pages land through a
  PR that a session opens from a `claude/*` branch with its own commit.
- `sync.yml` (daily 03:43 UTC, manual, and on main pushes touching `tools/**`): rebuilds
  `instawords/` from tafket's default branch, refreshes the InstaWords download link, the
  release feeds (`tools/sync-releases.mjs`) and the translators pages, runs the QA and, if anything changed, force-pushes one
  commit on top of main to `sync/pending` (deleted once main has it all). To land it: `git fetch origin main sync/pending`, a
  `claude/sync-<date>` branch from `origin/main`, `git diff --binary origin/main...origin/sync/pending | git apply --index`,
  commit as yourself, PR, merge when green. Never push the bot's commit itself as the PR head.
- `store-listings.yml` (daily, manual): checks the store listings in `data/listings.json` and FAILS naming the ones that changed
  state (read-only). Land it: set `live` in `data/listings.json`, `node tools/sync-listings.mjs --offline`, PR.
- `catalog-check.yml` (PRs and pushes touching `data/arabic-games.json`, manual): the app's
  `tools/check_catalog.py --download` (arrabha-library main, checked out into `./app`); notice + pass while it is missing.
- `catalog-pages.yml` (main pushes touching `data/arabic-games.json` or a game page, manual): read-only; warns when the translators
  pages on main lag behind the catalog. `site-qa.yml` runs `tools/translators-page.mjs` before its tests on the light path only
  (a catalog-only PR); a full-path PR fails while the pages are stale (run the script, commit both pages). `translators.js`
  draws the list from the same-origin catalog meanwhile. `tests/lib/catalog-rules.mjs`
  `tests/lib/catalog-rules.mjs` checks every entry by rules (no per-game constants; a game page is optional; an existing entry's file
  changes only with a new version, compared with the base branch), so a catalog-only PR from Arrabha's «انشر» is green with no hand step.
  The same rules verify publisher signatures (`signatures`, `tools/catalog-signatures.mjs`) against `data/publisher-keys.json` when it exists
  (skipped while it does not) and accept «انشر»'s `changes_ar` and `patches`; no workflow may rewrite catalog entries (a bot edit breaks their signature).
- `catalog-sign.yml` (main pushes touching `data/arabic-games.json`, manual): signs it with the secret
  `CATALOG_SIGNING_KEY` (the app's `tools/catalog_key.py`) and force-pushes the PAIR (that main commit's catalog blob + its `.sig`,
  one parentless commit) to the branch `catalog-signed` if it changed; readers take both files from that branch, never the `.sig`
  with fastkiwi.app's catalog. Notice + pass while the secret or the tool is missing.

## Release

There are no versions or tags: every push to `main` is live. The site publishes when green (D-046), so merge site PRs once CI passes.
`sync.yml` prepares the one automatic change (`sync/pending`, landed by a session's PR); it reflects what the app repos already published
(and tafket's default branch), so the app repos must follow the train for it to stay on schedule.

## Do not move or rename

- `tools/build-pages.mjs` and `.github/workflows/pages.yml` decide what is published (see README, "Publishing"); a new top-level file or folder is published unless `internal()` in the script excludes it.

- `CNAME` (custom domain fastkiwi.app) and `.nojekyll` (serve files as-is).
- `965c86191a799732a28a31772e96c023.txt` at the root (IndexNow key; its content is its own name).
- `tafqit/` redirect stubs (`index.html`, `bulk.html`, `excel.html` → `../instawords/`) and
  `tafqit/Tafqit.bas`; also the redirect stubs `instafind/`, `remember-me/`, `local-ai-chat/`.
- `img/` and `fonts/`: used by every page and linked from other repos (e.g. tafket's site links
  `https://fastkiwi.app/img/...`).
- `instawords/`, `releases.xml`, `ar/releases.xml`: written by `sync.yml`; don't hand-edit them.
- `robots.txt`, `sitemap.xml`, `llms.txt`, `site.webmanifest`, `404.html`.
- `data/arabic-numbers.json` and its schema: other apps copy them from this URL at build time. Regenerate the
  JSON with InstaWords' `scripts/export-dictionary.mjs`; never hand-edit it (data/README.md).

## Pending for the owner

- From tafket's docs/ROADMAP.md: turn on "Enforce HTTPS" (Settings → Pages).
- Add the secret `CATALOG_SIGNING_KEY` (Settings → Secrets and variables → Actions) so `catalog-sign.yml` signs the game catalog
  (Arrabha Library must read the catalog and its `.sig` from the `catalog-signed` branch before a public key is embedded in it).
