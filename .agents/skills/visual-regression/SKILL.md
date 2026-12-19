---
name: visual-regression
description: 'Use for project screenshots, visual regression checks, and comparing rendered pages, metadata or browser errors across snapshots or environments.'
---

# Screenshots and visual comparisons

Work from the project root in the DDEV web container. Default to local pages. Only access
public remote pages for explicitly requested comparisons. Never run Deployer or sync data.
Keep snapshots in ignored `screenshots/` and avoid capturing private content.

## Single screenshot

```bash
node .ddev/scripts/screenshot.cjs "$DDEV_PRIMARY_URL" screenshots/home.png --full-page
```

Use `--selector=CSS` for an element. For custom flows, load the global Playwright module with
`require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright')`.
The web image includes Chromium, pixelmatch and pngjs. For local DDEV certificates use
`ignoreHTTPSErrors: true` on the context; use `--no-sandbox` if required inside the container.
ImageMagick `convert` can crop large images.

## Compare snapshots

Use `.ddev/scripts/shots.cjs` for batch capture. Choose unused labels. Capture the baseline
before editing, then repeat with the same paths and viewports after the change:

```bash
node .ddev/scripts/shots.cjs list
node .ddev/scripts/shots.cjs capture local before --urls="${DDEV_PRIMARY_URL%/}/" --viewports=desktop,mobile
node .ddev/scripts/shots.cjs capture local after --urls-from=before --viewports=desktop,mobile
node .ddev/scripts/shots.cjs compare before after
```

- `capture <alias|url> [label]` defaults to the sitemap and a dated label. `local` uses
  `DDEV_PRIMARY_URL`. For requested environment comparisons, use the remote alias for the
  baseline. The script reads `DEP_<STAGE>_URL` constants statically from `deploy/config.php`.
  `.ddev/scripts/shots.config.json` provides optional `bases`, viewports and selectors.
- Limit scope with `--urls=/a,/b`, `--urls=file.txt`, `--filter=<regex>` or `--only=N`.
  For the homepage use an absolute URL: the script interprets `/` as a filesystem path.
  Other options include `--viewports=laptop,tablet,1920x1080@2`, `--max-height=25000` and
  `--force` (overwrites selected captures; preserve existing user snapshots).
- Rendering hides the consent banner and BetterNavigator, reduces motion, disables animations,
  loads lazy images, resets sliders and pauses videos. Check motion separately. Leave third-party
  content visible so failed embeds remain detectable. Disclose any ad hoc `--mask=<css>` overrides.
- For a requested public host that resolves differently in the container, compare `dig +short <host>`
  with public DNS and check for stale host mappings inherited by Docker.

## Review results

Each `screenshots/<label>/` contains a manifest and per-viewport PNG and JSON files. The comparison
writes `screenshots/compare/<A>__vs__<B>/index.html` and `results.json`. Review every non-`same`
result and inspect relevant diff images. Origins and `?m=` cache busters are normalised.

- `error`: failed capture, HTTP status change or new JS/HTTP errors.
- `changed`: pixel difference above `--threshold` (default 0.5%) or content/metadata changes.
- `minor`: smaller pixel differences or JSON-LD-only changes.

Report the compared labels, paths, viewports, unexpected changes and report location.
