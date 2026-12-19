---
name: elemental-block
description: 'Use when adding or modifying Silverstripe Elemental blocks (BaseElement, ElementalArea, allowed_elements). Covers CMS fields, inline_editable, getType(), getSummary(), purplespider/silverstripe-visual-block-picker preview screenshots, versioned $owns, .ss templates, style.css and Vite, de_CH.yml translations, PopulateTask fixtures and sake db:build --flush.'
---

# Add or change an Elemental block

Trace a similar block across the project before editing. For an existing block, preserve
stored field names, table names, relations and translation keys unless a migration is planned.
Check each step below and change only what the task needs. Consult `silverstripe-docs` for
framework APIs and `modern-web-guidance` before template, CSS or client-side work.

## Model and CMS

1. Create `app/src/Elements/ElementExample.php` in `App\Elements`, extending
   `DNADesign\Elemental\Models\BaseElement`. Check `app/src/Extensions/ElementExtension.php`
   for shared fields and behaviour. Choose a unique `$table_name`, an English `$singular_name`
   and an existing `$icon` class. See `ElementMaps.php` for an example.
2. Define `$db` and relations. For versioned assets or child records that should publish with
   the block, list the relation names in `$owns`. Check the implications for shared records.
   `ElementLocalVideo.php` shows owned files and `ElementDownloads.php` shows sorted relations.
3. Extend `parent::getCMSFields()` and `parent::fieldLabels()` as needed. The project's
   `BaseElement` config sets `inline_editable: false`. Inherit it unless the block needs a
   deliberate `$inline_editable` override and its fields work in the inline editor.
4. Return a translated picker label from `getType()`, e.g. `_t(self::class . '.BlockType', 'Example')`.
   Use `getSummary()` for a concise, safely escaped CMS preview. For a thumbnail, extend
   `parent::provideBlockSchema()` as in `ElementLocalVideo.php`. Handle missing relations.
5. In `app/_config/mysite.yml`, check the separate `allowed_elements` lists for
   `App\Models\ElementPage` and `SilverStripe\Blog\Model\BlogPost`. Add the fully qualified
   class only to the intended page types. Picker groups control card order separately.

## Rendering and translations

- Match the PHP class with `themes/default/templates/App/Elements/ElementExample.ss`.
  Reuse `<% include App/Includes/ElementTitle %>` where appropriate, respect `$ShowTitle`
  and width settings, and guard optional content. Scope IDs and interactions per block instance.
- For globally loaded styles, add a partial such as `themes/default/src/css/components/_example.css`
  and import it near the top of `themes/default/src/css/style.css` with
  `@import "./components/_example.css";`. Scope selectors to the rendered block wrapper.
- For styles loaded only with the block, follow `ElementLocalVideo.ss`: register the CSS entry
  in `themes/default/vite.config.js` and load it with `<% vite 'src/css/example.css' %>`.
  Choose one loading path to avoid duplicate CSS.
- Use English defaults with `_t()` and `<%t ... %>`. Add differing Swiss German strings under
  the matching class key in `app/lang/de_CH.yml`, including `BlockType`, field labels and help text.
- For JSON-LD contributions use the `structured-data-schema` skill. `provideBlockSchema()`
  supplies the CMS preview; `provideSchemaEntities()` supplies structured data.

## Visual Block Picker preview

For each new block, add a preview for `purplespider/silverstripe-visual-block-picker`.
Refresh it when the layout changes. The **Add block** picker uses a static image;
`provideBlockSchema()` controls the preview of an existing block in the editor.

1. Use the `visual-regression` skill and `screenshot.cjs --selector=...` to capture just
   the rendered block with representative, public-safe sample content. Keep the source
   capture under `screenshots/`. Exclude editor controls, overlays and personal data.
2. Crop to 16:9 (the card uses `object-fit: cover`) and save an optimised 640×360 WebP
   as `public/images/blocks/ElementExample.webp`. Create the directory if needed. Match
   the PHP class name exactly. For name collisions use `App-Elements-ElementExample.webp`;
   the hyphenated fully qualified name takes precedence. No Vite entry or vendor exposure
   is needed. This image is publicly accessible.
3. Flush local caches and verify the intended card in **Add block**. If it falls back to
   the icon, check the filename and `PurpleSpider\VisualBlockPicker\Services\ScreenshotResolver`
   with `urlForClass()` for the block class. If no suitable example can be captured, report
   the missing preview and leave the icon fallback in place.

## Fixtures and checks

- When sample content is in scope, update `app/fixtures/populate.yml`. Follow the `ElementMaps`
  fixture: use a unique alias under the block class and reference an existing area with
  `ParentID: =>DNADesign\Elemental\Models\ElementalArea.kontaktArea` (choose the actual area).
  Check the page's `ElementalAreaID`, sort order and required relations.
- **Never run PopulateTask.** `app/_config/populate.yml` configures `truncate_objects`
  and recursive publishing. Check fixture references and lint YAML without importing it.
- Follow `AGENTS.md` for PHP diagnostics, formatting and YAML linting. For new classes, schema
  or config changes run **db:build - local** (`php ./vendor/bin/sake db:build --flush`).
  Rebuild the theme when needed. Template-only edits require no database build.
- Verify the block appears on intended page types. On disposable test content check editing,
  saving, reopening and publishing, including owned relations. Compare draft and published output.
  Check empty and populated states, hidden titles, repeated instances and mobile/desktop rendering.
  Use `visual-regression` for comparisons and report any checks that could not be run.
