# Task: silverstripe/assets on Intervention Image 4.4 (patch module)

Status: active (module published, in use with libvips; long-lived patch until Silverstripe CMS 7)

## Context & Goal
`silverstripe/assets` 3.x hard-requires `intervention/image ^3.9` (started on assets 3.2.2 / intervention 3.11.10 / `intervention/gif` 4.2.4).
Run it on Intervention **4.x** (needs PHP ^8.3 + `intervention/gif ^5`; env is PHP 8.5) without waiting for upstream,
delivered as a small reusable Composer package that carries the patches. Current target: `silverstripe/assets ~3.3.4`, `silverstripe/asset-admin` 3.3.x, `intervention/image ^4.4`, optional `intervention/image-driver-vips` 4.2.x.

Module repo: https://github.com/lerni/silverstripe-assets-intervention4 (local dev copy in `packages/silverstripe-assets-intervention4/`).

### Silverstripe CMS 6 fixed dependencies – why this can only land in 7.0
`intervention/image` is on the [Silverstripe CMS 6 fixed dependencies](https://docs.silverstripe.org/en/6/project_governance/fixed_dependencies/) list: **major line 3 for the whole lifetime of CMS 6** (together with `guzzlehttp/guzzle` 7, `league/flysystem` 3, `monolog/monolog` 3, `phpunit/phpunit` 11, `symfony/*` 7, …).
Consequences:
- Upstream `silverstripe/assets` 3.x (CMS 6.x, including 6.4) will **never** move to Intervention Image 4 – a new major of a fixed dependency is a breaking change reserved for the next major.
- Hence this module can **never be upstreamed into the 3.x line / CMS 6.4**. The earlier expectation "assets 3.4 / Silverstripe 6.4 solves it" only applies to patch `0001` (stream read, merged into `3.x`), not to the Intervention 4 port (`0002`, `0004`, `0005`).
- The only realistic upstream target for the Intervention 4 port is **Silverstripe CMS 7.0 / `silverstripe/assets` 4.0**. Until then the patch module is the permanent solution and must be kept alive per assets minor (`~3.3.x`, later `~3.4.x`, …).
- The `provide: intervention/image 3.11.99` trick in the module is therefore a deliberate, long-lived workaround of the fixed-dependency constraint, not a temporary shim. Revisit when CMS 7 branches/pre-releases appear (drop the module, check that `assets` 4 requires `intervention/image ^4`).
- Upstream PRs for the port (e.g. test patch) should target the `main`/7.0 branch of `silverstripe-assets`, not `3.x`.

### Decisions
- Delivery: **cweagans/composer-patches ^2**, upstream `silverstripe/silverstripe-assets` stays the base (no fork).
- Scope: port + low-risk wins. Base = the author's own upstream PR (#716, commits `e0d93ec`, `5f11cc6`: read image from stream, no temp file; **merged into assets `3.x`**, ships with assets 3.4 / Silverstripe 6.4 → patch `0001` can be dropped then; the v4 port itself cannot, see fixed dependencies above).
- **Patch module name (decided, published): `lerni/silverstripe-assets-intervention4`**
  - Follows the existing `lerni/silverstripe-*` naming (`-tracking`, `-webmanifest`, `-google-indexing`).
  - Composer `type: library` (NOT `silverstripe-vendormodule`; it ships no `_config`, so it must not enter the Silverstripe manifest).
  - Not on Packagist: consumers add a `vcs` repository.
  - Branch `main`; tags follow the assets minor it patches: `3.2.0–3.2.2` (assets ~3.2), `3.3.0–3.3.3` (assets ~3.3.x). `main` HEAD (`8fd931e`, 2026-11-19) already requires `silverstripe/assets ~3.3.4` and drops patch 0007, but is **not tagged yet** (latest tag `3.3.3`).

### Module layout (`lerni/silverstripe-assets-intervention4`, current)
```
composer.json         require: php ^8.3, cweagans/composer-patches ^2, silverstripe/assets ~3.3.4, intervention/image ^4.4
                      conflict: silverstripe/asset-admin <3.3.0 || >=3.4.0, intervention/image-driver-vips <4.2.0 || >=4.3.0
                      provide: intervention/image 3.11.99   (satisfies assets' ^3.9 – see fixed dependencies)
                      extra.patches (public raw-URL per tag + sha256):
                        silverstripe/assets:             0001, 0002, 0004
                        silverstripe/asset-admin:        0005
                        intervention/image-driver-vips:  0006
patches/
  0001-stream-read-no-tempfile.patch                   (PR #716, merged in 3.x; drop with assets >= 3.4)
  0002-intervention-image-4.patch                      (v4 port: InterventionBackend, ManagerFactory, FileConverter, composer.json)
  0003-unload-resource-after-dimension-cache-miss      (merged upstream #718, assets 3.3.2; only applied by 3.2.* tags; file removed from patches/)
  0004-vips-ensure-in-memory.patch                     (VipsCore::ensureInMemory() before encode/clone, fixes chained sequential pipelines)
  0005-asset-admin-image-editor-intervention-image-4.patch
  0006-vips-jxl-effort-default.patch                   (JXL effort 5, counterpart to image-driver-vips #113)
  0007-reset-image-backend-on-file-replace.patch       (merged upstream #725, assets 3.3.4; file kept for tags 3.3.2/3.3.3, no longer in extra.patches)
  upstream/tests-intervention-image-4.patch            (tests; not applied, dist has no tests/)
README.md             motivation (libvips), patch table, companions, install/update/release/regenerate steps
```
Companions (documented in the module README, until merged upstream): `axllent/silverstripe-scaled-uploads` fork branch `fix/read-source-from-asset-store` (temp-file round trip vs. stream backend), `jonom/focuspoint` fork branch for [jonom/silverstripe-focuspoint#130](https://github.com/jonom/silverstripe-focuspoint/pull/130) (guard against stale cached dimensions, clamp focus coordinates).
**Key constraint (verified in composer-patches docs):** patches defined by a *dependency* must use **public URLs**, not local paths
(paths are always resolved relative to the project root, never the dependency). So module `extra.patches` points at
`https://raw.githubusercontent.com/lerni/silverstripe-assets-intervention4/<tag>/patches/....patch` with a pinned `sha256`.
Fallback if URL-in-dependency is troublesome: root `extra.patches` with local path `vendor/lerni/silverstripe-assets-intervention4/patches/...` (needs verification that the package is installed before patching) or a copy in the project `patches/` dir.
Until the repo is published, develop with the root `repositories` entry `{ "type": "path", "url": "../silverstripe-assets-intervention4" }` (or temp vcs) and root-local patch paths.

### Root `composer.json` changes (as implemented)
- `config.allow-plugins`: `"cweagans/composer-patches": true`
- `repositories`: `vcs` entry `https://github.com/lerni/silverstripe-assets-intervention4` (was a `path` entry during development)
- `require`: `"lerni/silverstripe-assets-intervention4": "^3.3"`, `"intervention/image-driver-vips": "^4.2"`. **No alias**: the inline alias `4.4.0 as 3.11.99` does not resolve (tested). The module `provide`s `intervention/image 3.11.99` instead, which satisfies assets' `^3.9` while the real 4.4.0 is installed. A patched `composer.json` in vendor is NOT re-read by the resolver, hence the `provide`.
- Commit `patches.lock.json` alongside `composer.lock`. Patches must ship with deploys (composer install on server; no deployer script changes).

## Analysis: Intervention 3 → 4 changes that matter for assets
Sources: official v3→v4 upgrade guide, 4.4.0 source, releases page.

| Area | v3 (current) | v4 (needed) |
|---|---|---|
| `InterventionManagerFactory`, app `ImageManagerFactory` | `ImageManager::withDriver($d, ...$p)` | `new ImageManager($d, ...$p)` (`usingDriver()` returns the interface type) |
| Driver access (backend x2, converter x2, `GDImageTest`, `ImagickImageTest`) | `$manager->driver()` | public property `$manager->driver` |
| Decoding (`getImageResource`, `loadFrom`) | `read($stream\|$path)` | `decodeStream()` (resource; 4.4 also PSR-7) / `decodePath()` |
| Encoding (`writeToStore`) | `encodeByExtension($e, quality: q)` | `encodeUsingFileExtension($e, quality: q)` |
| `writeTo` | `save($path, $quality)` positional | **`save($path, quality: $q)`** – v4 filters options by name, positional is silently dropped |
| `paddedResize` colours | `Rgb\Color::create('FFFFFF')`, int alpha 0–255 | `Color::parse($hex)`; alpha float 0–1 → `withTransparency()` (cover with a test) |
| Exceptions | `DecoderException`, `EncoderException` | new tree under `ImageException`→`RuntimeException`→`DriverException`; unknown/unsupported encoder ext → `NotSupportedException` (a `LogicException`!); `FilesystemException` for missing/unreadable files. Catch accordingly in `writeToStore`/`writeTo` (keep `[]`/`false`), classify in `getImageResource`/`loadFrom` (`ImageDecoderException`→INVALID, `FilesystemException`→MISSING, else UNKNOWN) |
| Manager config (`image.yml`) | `autoOrientation: true` | still valid; v4 `Config::prepareOptions()` unwraps a single array arg → app-level factory workaround may become unnecessary (verify) |

Unchanged: `scale`, `scaleDown`, `resize`, `contain`, `cover`, `crop` (positional compatible), string alignments (`'top-left'`, `'center'`), `removeAnimation`, `isAnimated`, `width/height`, `AbstractEncoder::DEFAULT_QUALITY`, `driver->config()->decodeAnimation`, `driver->supports('avif')`.
Not used by assets: `pickColor→colorAt`, `pad→containDown`, `place→insert`, `flop`, `greyscale`, `rotate` direction, `toJpeg()` etc.
Collateral: `jonom/focuspoint` *tests* use `pickColor()` (rename to `colorAt()`; test-only, note upstream). `app/src/Utility/ImageManagerFactory.php` uses `withDriver` – must change in the same commit as the vendor bump.
EXIF/orientation with the stream loader is safe in v4 (Imagick `StreamImageDecoder`→`BinaryImageDecoder` extracts EXIF for JPEG/TIFF); existing tests `testAutoOrientateOnEXIFData`, `testExifOrientationOnManipulatedImage` cover it.

## Opportunities
In this patch: named `quality:`, wider exception handling + finer failure classification, Imagick fixes (4.4.0 crop resolution unit), stream/PSR-7 decoding.
Later (not planned, dropped from `NEXT.md`): `strip` option (privacy/size), palette API (`colors()->dominant()`), JXL/HEIC/ICO formats via `supports()`, `containDown`/`coverDown` (needs new `Image_Backend` API), libvips driver `intervention/image-driver-vips` (FFI + system libvips; spike for `ResizeOversizedImagesTask`).

## Risks
- **Permanent for the whole CMS 6 lifetime** (fixed dependency `intervention/image` 3): every assets/asset-admin minor (3.4 → CMS 6.4 …) needs a new module release; composer-patches fails loudly on conflicts (desired; the `~3.3.4` / asset-admin `conflict` constraints make it explicit). Revisit at CMS 7.0.
- `composer-patches` cannot constrain patches by package version → one tag line per assets minor/patch level (e.g. 0007 only in tags for assets < 3.3.4).
- Output differences (quality mapping, PNG/AVIF/WebP, EXIF orientation, animated GIF/WebP, CMYK, transparency) → compare variants 3.11 vs 4.4.
- Raw upstream commit diffs may not apply to the 3.2.2 tag → derive 0001 with `git diff` of the touched file.
- Dev clone in `vendor/silverstripe/assets` is a source install: export patches from it, then reinstall from dist to verify.

## Todos (tracked in session SQL)
1. `baseline-tests` – assets + focuspoint tests and sample variants on 3.11.10.
2. `create-patch-module` – create repo/dir `lerni/silverstripe-assets-intervention4` (composer.json, README, patches/).
3. `composer-patches-setup` – root allow-plugins, repositories, alias override, dry-run.
4. `patch-0001-stream` – patch from the user's upstream commits.
5. `port-assets-v4` – port in the vendor clone (branch) + tests.
6. `app-factory-update` – `app/src/Utility/ImageManagerFactory.php`.
7. `export-patch-0002` – export, reinstall from dist, verify patches apply cleanly (+ `patches.lock.json`).
8. `verify-and-compare` – tests (GD + Imagick), `db:build`, manual CMS checks, 3.11 vs 4.4 comparison.
9. `docs-and-followups` – finish spec, `NEXT.md` entries; present diff, no commit without permission.

## System Constraints
- Follow conventions in `AGENTS.md` and `.prompts/system/silverstripe-conventions.md`
- No git write operations (commit/push/tag) without explicit permission; no deploy scripts.
- Run `php-cs-fixer` on edited project PHP files (not on vendor/patch files).

## Execution Log
- Agent: Copilot
- Module (decided): **`lerni/silverstripe-assets-intervention4`**, cweagans/composer-patches ^2. Started in `packages/silverstripe-assets-intervention4/` (path repository); now published as its own repo (https://github.com/lerni/silverstripe-assets-intervention4), the local dir is the working clone.
- **Deviation from plan:** root alias `intervention/image 4.4.0 as 3.11.99` does NOT work (Composer ignores inline aliases on tagged releases). The module instead `provide`s `intervention/image: 3.11.99`; the root only requires the module (`*@dev`) + `allow-plugins` entry + path repository.
- **Deviation from plan:** dist archive of silverstripe/assets has no `tests/`, so a Composer patch can't touch tests. Patches split: `0001` (stream, upstream commits), `0002` (v4 port: src + composer.json), `upstream/0003` (tests, not applied; for upstream PR).
- Dependency patches (module `extra.patches`) work with project-relative paths in dev; before publishing switch to pinned raw URLs + `sha256` (documented in README).
- Done: baseline (v3.11.10): GD 28, Imagick 28, Conversion 20, ImageManipulation 43 tests green. On v4.4.0: GD/Imagick 32 each (4 new tests), Conversion 20, ImageManipulation 43 green, also on a clean `composer patches-repatch` install. Full assets suite: identical 6 failures + 17 errors on v3 baseline and v4 (project-environment related, unrelated to Intervention). FocusPoint: 2 errors (`pickColor()` -> `colorAt()`), test-suite only.
- Done: `app/src/Utility/ImageManagerFactory.php` (`new ImageManager`), real assets via ssshell with Imagick (Scale/Fill/Pad/AVIF convert), front page 200.
- Mutation check confirmed v4 silently drops positional `quality` (new test `testWriteToAppliesQuality` fails without `quality:`).
- Module published (`lerni/silverstripe-assets-intervention4` 3.2.2 via vcs repository, patches 0001-0004 applied in the project).
- Module history after that (dev-history of the module repo, 2026-10-23 → 2026-11-19):
  - `3.2.x` → `3.3.x`: support for assets 3.3.2; patch `0003` (dimension cache memory release) merged upstream (#718) and no longer applied for 3.3.x.
  - Added `0005` (asset-admin `ImageEditor` port to Intervention 4 + `ensureInMemory()`), `silverstripe/asset-admin` `conflict` constraint (`>=3.3.0 <3.4.0`).
  - Added `0006` (JXL effort default 5 for `intervention/image-driver-vips`, complements driver PR #113); `intervention/image-driver-vips` constrained to `4.2.x`.
  - Added `0007` (reset cached `Image_Backend` on `File`/`DBFile` replacement; stale dimensions after the image editor broke `FocusFill*()`; upstream issue #724 / PR #725 merged, assets 3.3.4). Since `main` requires `~3.3.4`, 0007 is removed from `extra.patches` (file kept for tags 3.3.2/3.3.3).
  - README expanded: motivation (Imagick pixel-cache/OOM vs libvips), patch table, libvips/FFI requirements, project glue (`ImageManagerFactory`, `VIPS_CONCURRENCY`, `AvifFileConverter`), encoder-effort measurements, companions (`scaled-uploads`, `focuspoint` #130), release/regenerate steps.
  - Latest tag `3.3.3`; commit `8fd931e` (`~3.3.4`, drop 0007) on `main` is **not tagged/released yet**.
- Project state (root `composer.json`): `lerni/silverstripe-assets-intervention4 ^3.3` (vcs repo), `intervention/image-driver-vips ^4.2`. **Locked** in `composer.lock`: module 3.3.0, assets 3.3.2, asset-admin 3.3.1, intervention/image 4.4.1, intervention/gif 5.0.1, driver-vips 4.2.0, focuspoint 6.0.2 → needs `composer update` (assets 3.3.4, module new tag) + `composer patches-relock` / `patches-repatch` once the module is tagged.
- Spec correction: the earlier assumption that upstream 3.4/6.4 would make the module obsolete was wrong for the v4 port – `intervention/image` is a CMS 6 fixed dependency (major 3), so the port can only land in CMS 7.0 (see top).
- **Switched the project to libvips** (`intervention/image-driver-vips` ^4.2 + `jcupitt/vips`): `app/_config/image.yml` (own block `app-image-backend`, `After: '#assetsimage', '#assetsimage-imagick'`) sets `InterventionImageDriver` to `Intervention\Image\Drivers\Vips\Driver`, plus `ImageManagerFactory` (autoOrientation, `VIPS_CONCURRENCY`), `AvifFileConverter` and `Image_Backend` `Quality: 84`. Verified with `db:build --flush`: Scale/Fill/Pad, chained `ScaleMaxHeight()->Convert('webp')`, AVIF convert, EXIF orientation (landscape-to-portrait 450x600), animated GIF kept, padded alpha, `writeTo()` quality; image test base (34 tests) green on Vips (temporary test class), GD and Imagick; Conversion (20) and ImageManipulation (43) green. Requirements: `ext-ffi` (`ffi.enable`), system `libvips42` (both already in `.ddev`); test/live servers need the same.
- The corrupt hunk header in `patches/upstream/tests-intervention-image-4.patch` (+110 -> +109) was fixed and committed in the module repo (`eb56e26`, "rename upstream test patch").
- Not done / open: tag + push the module for assets 3.3.4 and update the project lock; manual CMS checks (upload through the asset admin, CMYK); visual/size comparison 3.11/Imagick vs 4.4/vips; test/live must have libvips + FFI before deploying; prepare upstream PR for the port against the CMS 7 / assets `main` branch when it opens; keep the module in step with every new assets/asset-admin minor until then. Remaining ideas are listed under "Opportunities" above. Nothing committed in the project.
- Result Commit(s): `<sha>`
