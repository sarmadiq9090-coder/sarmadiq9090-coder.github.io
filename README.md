# FastKiwi

Home page for all FastKiwi apps, served at https://fastkiwi.app/ by GitHub Pages.
Every project repo with GitHub Pages turned on appears automatically at `https://fastkiwi.app/<repo>/`.

Rule for every page: visitors stay on fastkiwi.app for every action. The only links to github.com are
explicit, labelled GitHub buttons (`data-github`, text containing "GitHub") and direct release-asset downloads.
The one other off-site link is Microsoft's official Store badge (`data-store`, self-hosted `img/store/get-it-from-microsoft-en-us-dark.svg` / `-ar.svg`,
copied unchanged from get.microsoft.com) to `https://apps.microsoft.com/detail/<id>`, only for an app that `data/apps.json` marks
`store.live`, with only the badge's own parameters and a campaign ID (`?referrer=appbadge&cid=fastkiwi-site&mode=full`), nothing that tracks visitors. `store/` and `ar/store/` list each app's Store, direct-download and winget status.
The one non-web link is `arrabha://game/<id>` («افتحه في مكتبة عرّبها» / "Open in Arrabha Library"): it opens the Arrabha Library app on that game's details and never installs anything by itself. It appears only on a game's own page (`game-localizations/<id>/`, `ar/game-localizations/<id>/`), only for an `id` in `data/arabic-games.json`, with a line under it linking to `arrabha-library/` (`arrabha-library/ar/`) for visitors without the app.
The one third-party request a page makes is the visitor's own submit on `games/requests/` and `ar/games/requests/`: a single POST to FastKiwi's Google Form, only when Send is pressed (nothing is loaded from Google on page load, and the page links nowhere off-site). The same two pages read the requests list from this repository's `game-data` branch (`https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/game-data/data/game-requests.json`, GitHub, like the site itself; no cookies, no referrer; cached there about 5 minutes) and fall back to the frozen same-origin `data/game-requests.json`. Every scrapbook and document page carries a `<meta>` Content-Security-Policy and referrer policy (`tools/lib/headmeta.mjs`, written into the generated pages by their generators and checked by `tests/pages-build.test.mjs`); its `connect-src` lists exactly `api.github.com`, `raw.githubusercontent.com` and `docs.google.com`, so a page that calls another host needs that host added there. Not covered: `instawords/` (written by `sync.yml`), the redirect stubs and `tools/`.

## Publishing (`.github/workflows/pages.yml`)

The site is published from a built folder, not from the repository root: `node tools/build-pages.mjs _site` copies every tracked file except the project's own (`CLAUDE.md`, `README.md`, `docs/`, `tests/`, `package*.json`, `.github/`, `tools/*.mjs`, `tools/lib/*.mjs`, `tools/*.txt`), and `pages.yml` deploys that folder on every push to `main`. This needs Settings > Pages > Source = "GitHub Actions" (owner only); while it is still "Deploy from a branch" the workflow fails at its first Pages step and the site is served from `main` as before. A file the pages load must not match the exclusions: `tests/pages-build.test.mjs` checks that every local link and asset of every published page is in the folder.

## Arrabha pages (`data/arrabha.json`)

`arrabha/` and `ar/arrabha/` (the Arrabha game translator for Windows and its Android remote app) and the Arrabha cards, rows and sections on `windows/`, `phone/`, `downloads/` and `releases/` (both languages, between `tools/build-arrabha-pages.mjs` marker comments) are written by `node tools/build-arrabha-pages.mjs` from `data/arrabha.json`, the one place with the versions (links are derived from them), and from the catalog's `library` entry for Arrabha Library. To release a version: change its number (and the sha256, `SHA256_PENDING` until known) in `data/arrabha.json`, run the script, commit the pages. `tests/arrabha-pages.test.mjs` fails while they differ. `releases.xml` is still written by `sync.yml` from the four apps' GitHub releases; Arrabha is not in the feed (its repository mixes the program's and the phone app's tags).

## Shared data (`data/`)

- `data/arabic-numbers.json` («قاموس عربي موحّد»): the Arabic number words, digits, separators and the digit rule
  (123 by default, ١٢٣ as an option) that every FastKiwi app copies at build time from
  https://fastkiwi.app/data/arabic-numbers.json. Generated from InstaWords (`scripts/export-dictionary.mjs`), never
  hand-edited; schema `data/arabic-numbers.schema.json`; details in [data/README.md](data/README.md).
- `game-localizations/translators/` and `ar/game-localizations/translators/` («المعرّبون»): the catalog grouped by its optional `translator` field, written by
  `node tools/translators-page.mjs` from `data/arabic-games.json`. Run it after editing the catalog; `tests/arabic-games-data.test.mjs` fails while the pages are out of date
  (Site QA rewrites them only for a catalog-only pull request, its light path, such as Arrabha's «انشر»; the next pull request must carry them, and `translators.js`
  on the page draws the list from the same-origin catalog meanwhile, a new game without a link).
- `games/<id>/` and `ar/games/<id>/` (one landing page per localized game, «تعريب لعبة …»), their list on `games/` and `ar/games/` and their block in `sitemap.xml`: written by
  `node tools/build-game-pages.mjs` from `data/arabic-games.json` (published games, plus a lighter «قريباً» page per `upcoming` item). Each links the game's
  hand-written page (`game-localizations/<id>/`: manual install, checksum, the only place for `arrabha://`). Run it after editing the catalog;
  `tests/game-pages.test.mjs` (full path of Site QA only, so a catalog-only «انشر» pull request stays green) fails while they are out of date.
- «قريباً» / "Coming soon" on `games/` and `ar/games/`: the catalog's optional top-level `upcoming` list (Arrabha Library 1.3.0: announced
  localizations, nothing to download), rendered in the browser by `game-upcoming.js` (text only, hidden while the list is empty). Arrabha adds and
  removes items with catalog-only pull requests; `tests/lib/catalog-rules.mjs` checks every item as the library does (id, names ≤ 200, store,
  appid for Steam, `note_ar` ≤ 1000, `expected` YYYY-MM[-DD], at most 200, unique) and fails an id that is also in `games`: the pull request that
  publishes a game takes it off `upcoming`.

## Tests

```sh
npm ci && npx playwright install chromium   # or use a globally installed Playwright
npm test                                    # tools tests + the browser QA (screenshots in tests/output/)
npm run test:quick                          # the same without screenshots
npm run test:live                           # checks the live site, with the real GitHub API
```

- `tests/qa.mjs`: every page at 12 widths, the hero, dialogs, releases and Lemon pages, redirects and feeds,
  with the GitHub API mocked from the apps' real release-note formats (`tests/fixtures/`), and `data/arabic-numbers.json`
  against its schema (`tests/lib/json-schema.mjs`).
- `tests/tools.test.mjs`: the feed generator and the InstaWords fallback updater.
- `tests/apps-data.test.mjs`: the schema of `data/apps.json`, the "More from FastKiwi" list the apps copy at build time
  ([docs/apps-data.md](docs/apps-data.md)).
- `tests/pdf-kit.mjs`: the FastKiwi Toolbox (`tools/`): PDF Kit's merge, split, images→PDF and PDF→images in a real browser,
  no request to other hosts, en/ar + RTL, offline via the service worker, strings, sitemap and the vendored files' sha256 (`npm run test:pdf`).
- `tests/live-check.mjs`: pages, links, images, download assets and versions on https://fastkiwi.app.

## Automation (`.github/workflows/`)

- `site-qa.yml`: the QA suite on every push and pull request.
- `live-check.yml`: weekly live check; opens (or updates) the issue "Live site check failed".
- `game-requests.yml`: every 6 hours; `tools/sync-game-requests.mjs` reads the public CSV of the game-localization requests (a Google Form owned by FastKiwi) rebuilds `data/game-requests.json`, `data/ratings.json`, `data/line-reports.json` and `data/line-suggestions.json`, runs their schema and shape tests (`tests/game-requests.test.mjs`) and, only if they changed, force-pushes them (plus a generated README, nothing else) as one parentless commit to the unprotected branch `game-data` (workflow token, `contents: write` only; never main, no pull request, no secret). Readers (the requests pages, Arrabha Library, Arrabha) take `https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/game-data/data/<file>` first and the copy on main (`fastkiwi.app/data/<file>`) when that fails; the copies on main are a frozen seed for old app versions and the tests, no longer updated. Requests are public; to remove one, delete its row in the responses sheet. Star ratings sent from `games/rate/` (opened by Arrabha Library) are rows named `@rate|<id>|<version>|<stars>|<reason>`: never listed as requests, summed into `data/ratings.json` (a game from 3 ratings). «Report a wrong line» (`games/report-line/`, opened by Arrabha Library after the player picks the line in his installed localization) sends `@line|<id>|<version>|<line id>|<reason>` (a 12-hex line id and one of six reason codes; never the line's text): never listed as requests, counted per game, version and line into `data/line-reports.json` (at most 200 lines per game), which the owner's Arrabha reads. With Arrabha Library 1.3.0 a report can carry a suggested correction: the library puts it in the page address's fragment (`#sv=1&b=<base>&w=<why>&s=<text>`, never sent to a server; the catalog's `"line_suggestions": 1` turns the library's button on), the page shows it, says it becomes public and lets the player edit or remove it, and posts it in the note field as `@sg|1|<line id>|<base>|<why>|<text>`; the sync checks it again with the page's own rules (`game-line-suggest.js`) and publishes it in `data/line-suggestions.json` (schema `data/line-suggestions.schema.json`; at most 3 per line, identical texts merged). To remove a suggestion for good, add the line printed by `git fetch origin game-data && git show origin/game-data:data/line-suggestions.json > sg.json && node tools/sync-game-requests.mjs --block <game id> <version> <line id> <n> --suggestions sg.json` (n = its position under that line in the published `data/line-suggestions.json`, from 1) to `tools/suggestion-blocklist.txt` (a hash of the folded text, never the text); a push of that file runs the sync at once. Counts are damped (bursts count once, a daily cap per name, a minimum count, a link/contact/deny-list filter: `tools/request-denylist.txt`) but stay spoofable in principle.
- main is protected (pull request + required check `qa`; a pull request opened by a workflow's token gets no checks), so no workflow pushes main or opens a pull request. Generated data goes to a branch of its own (`game-data`, `catalog-signed`); generated pages land with a pull request from a `claude/*` branch.
- `catalog-pages.yml`: after the catalog or a game page changes on main, runs `tools/translators-page.mjs` in its own checkout and warns when the translators pages on main are out of date (read-only; never commits).
- `catalog-check.yml`: on pull requests and pushes that change `data/arabic-games.json`; runs the Arrabha Library app's own checker (`tools/check_catalog.py` from `sarmadiq9090-coder/arrabha-library` main) with `--download`: every entry must pass the app's validation, and every zip (and mirror) its sha256, size, zip rules and `removal` lists. Passes with a notice while the checker is not on the app's main.
- Publisher signatures (2026-12-11): Arrabha's «انشر» can sign each catalog entry on the owner's PC (Ed25519; `signatures` on an entry and on `library`, next-key statements in a top-level `keys`; format in `tools/catalog-signatures.mjs`). The catalog tests verify them against `data/publisher-keys.json` (public keys only, `{"version": 1, "keys": [{"key_id", "pubkey", "added"}]}`) once that file exists, and skip the check while it does not; an entry signed on the base branch may not come back unsigned. The trust anchor is the key list in the Arrabha Library app. «انشر» also adds `changes_ar` (one Arabic «ما الجديد» line) and `patches` (the smaller update, library patch format 1) for a new version; `tools/check-catalog-zips.mjs` checks each patch asset like the zip.
- `catalog-sign.yml`: on main pushes that change `data/arabic-games.json`; signs it with the secret `CATALOG_SIGNING_KEY` (the app's `tools/catalog_key.py`) and, only if the pair changed, force-pushes `data/arabic-games.json` (the blob of that main commit) and `data/arabic-games.json.sig` (plus a README) as one parentless commit to the unprotected branch `catalog-signed`. A reader takes BOTH from `https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/catalog-signed/data/`, never this signature with the catalog on fastkiwi.app. Skips with a notice until the secret exists.
- `sync.yml`: daily; rebuilds `instawords/` from the InstaWords repo (formerly tafket), updates the static InstaWords download link,
  regenerates `releases.xml` and `ar/releases.xml` (`tools/sync-releases.mjs`) and the translators pages, runs the QA and, if anything changed,
  force-pushes one commit on top of main to the branch `sync/pending` (deleted once main has it all). A session lands it with its own commit
  on a `claude/*` branch and a pull request (steps at the top of the workflow).
- `store-listings.yml`: daily; checks the app-store listings in `data/listings.json` (`tools/sync-listings.mjs`) and fails, naming them, when one
  changed state (read-only). To land it: set `live` in `data/listings.json`, run `node tools/sync-listings.mjs --offline`, open a pull request.
