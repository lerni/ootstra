    # Task: Improve schema.org / JSON-LD output (registry + bug fixes)

    Status: active

    ## Context & Goal
    We use `spatie/schema-org` in a few places via extensions (`PageSchemaExtension`,
    `UrlifyExtension`, `Perso::PersoSchema()`, `ElementContentSection::FAQSchema()`),
    each returning `->toScript()` and output ad-hoc via `$XSchema.RAW` in specific
    `.ss` templates. This was compared against Tim's (DorsetDigital)
    `silverstripe-schema-manager` module, vendored for review at `/var/www/html/tim-schema`.

    Full comparison/analysis is in chat history (2026-09-20 session). Summary:
    our per-model `spatie` extensions are the right building blocks (typed,
    reuse existing CMS fields, no redundant data entry) but we lack a central
    registry, so entities aren't linked/deduped and are emitted as N independent
    `<script>` blocks instead of one linked `@graph`. Tim's module gets the
    registry/linking right but reintroduces redundant CMS fields (a whole
    parallel `SchemaOrganisation*` tab on SiteConfig duplicating Location/
    SocialLinks/DefaultHeaderSlides data) — we should NOT copy that part.

    Goal: fix the concrete bugs below, then add a lightweight request-scoped
    registry so all schema output merges into a single, correctly cross-linked
    `@graph` JSON-LD block, emitted automatically without needing to remember
    `$X.RAW` placement per template.

    ## Findings / Bugs to fix

    1. **Dangling `@id` reference**: `Perso::PersoSchema()` always sets
    `worksFor → {@id: .../#organization}`, but `$OrganisationSchema.RAW` is only
    ever rendered `<% if $isHomePage %>` in [themes/default/templates/Page.ss](../../themes/default/templates/Page.ss).
    On any non-home page (e.g. any Perso page), the referenced Organization
    node was never actually output on that page.
    2. **`@id` mismatch risk**: [app/src/Extensions/PageSchemaExtension.php](../../app/src/Extensions/PageSchemaExtension.php)
    builds the org id as `Director::absoluteBaseURL() . '/#organization'`
    (extra `/`), while `Perso.php` builds it as
    `Director::absoluteBaseURL() . '#organization'` (no `/`). Since
    `absoluteBaseURL()` already ends in `/`, these can produce different
    strings and silently break the `worksFor` link.
    3. **Duplicate code, only one half live**: `BreadcrumbListSchema()` exists in
    both `PageSchemaExtension` and `UrlifyExtension` with near-identical logic.
    `PageSchemaExtension`'s copy is called — [themes/default/templates/Page.ss](../../themes/default/templates/Page.ss)
    renders `$BreadcrumbListSchema.RAW` unconditionally, and `PageSchemaExtension`
    is applied to `Page`, so it runs on every page request. `UrlifyExtension`'s
    copy (applied only to `App\Models\Perso`) is the actually-dead one — no
    template renders `$BreadcrumbListSchema.RAW` in a `Perso`/
    `SlugHolderPage_Perso` context, so that duplicate never executes.
    4. **No `WebPage`/`WebSite` schema** exists at all currently, despite being
    the standard baseline (`Organization → WebSite → WebPage → BreadcrumbList`)
    that Google's own examples build on, and being derivable purely from data
    we already have (`Title`, `MetaDescription`/`DefaultMetaDescription`,
    `Created`, `LastEdited`, `AbsoluteLink()`).
    5. Organisation schema is currently home-only; it's referenced from other
    pages (Perso) so should be emitted site-wide (or the reference should be
    conditional on actually being present).

    ## Plan

    1. **Central `@id` helper** — one small class/trait (e.g.
    `App\Schema\SchemaIdentifiers` or static methods) providing
    `organizationId()`, `websiteId()`, `webPageId(SiteTree $page)` so every
    extension/model agrees on the exact string (no `rtrim`/slash drift).
    2. **Request-scoped registry** — small static class (similar shape to
    `tim-schema`'s `SchemaRegistry`, but our own, no new dependency):
    - `add(string $id, array $data)` merging via `array_replace_recursive`
    - `getGraph(): array`, `getJSON(): string`
    - `flush()` reset at request start
    Keep using **spatie/schema-org** to build entities (`->toArray()` or
    `->jsonSerialize()`), just push them into the registry instead of calling
    `->toScript()` inline in templates. Do not adopt Tim's hand-rolled
    `Schema` value classes — spatie already covers the full schema.org
    vocabulary.
    3. **Single output point** — a `Requirements_Backend` subclass (or simpler:
    a `ContentController`/`onAfterInit` extension calling
    `Requirements::insertHeadTags()` once) that emits exactly one
    `<script type="application/ld+json">` with `@context` + `@graph` from the
    registry. Remove the per-template `$X.RAW` calls in `Page.ss`,
    `ElementContentSection.ss`, `SlugHolderPage_Perso.ss` — replace with
    registry registration inside the existing extension methods
    (`OrganisationSchema()`, `PersoSchema()`, `FAQSchema()`), fired from
    `onAfterInit`/`onBeforeRender` so contribution still happens near the
    code that owns the data, but emission is centralized.
    4. **Emit Organisation + new WebPage/WebSite schema on every page**
    automatically (via one extension on `ContentController`), fixing bug #1
    and #5. Do **not** add new SiteConfig fields for this — keep reusing
    `Title`, `legalName`, `MetaDescription`, `Locations`, `SocialLinks`,
    `DefaultHeaderSlides` as `PageSchemaExtension` already does.
    5. **Dedupe `BreadcrumbListSchema()`** into one shared implementation, wire
    it into the registry (currently dead code) so breadcrumbs actually ship.
    6. **Optional**: add an `updateSchemaEntities(array &$entities)` (or similar)
    extension hook so future elements/modules can contribute without
    modifying core files — mirrors `tim-schema`'s `updateSchemaManagerEntities`
    hook, which is a clean pattern worth borrowing.
    7. Validate output with Google's Rich Results Test / Schema.org validator on
    a page with Perso + FAQ + breadcrumbs to confirm the merged graph resolves
    all `@id` references correctly.
    8. Once merged and validated, decide whether to keep `/var/www/html/tim-schema`
    vendored for reference or remove it (it's not a composer dependency).

    ## System Constraints
    - Follow conventions in `AGENTS.md` and existing `_config`/i18n patterns.
    - Keep `spatie/schema-org` as the schema-building library; no new schema.org
    dependency.
    - No new redundant CMS fields — reuse existing Location/SocialLinks/SiteConfig
    data as the current `PageSchemaExtension` already does.
    - Run `php ./vendor/bin/php-cs-fixer fix <file>` on every modified PHP file.

    ## Execution Log
    - Agent: GitHub Copilot (Claude Sonnet 4.5), analysis session 2026-09-20
    - Implemented 2026-10-09 (Copilot), committed as [53b38a7](https://github.com/lerni/ootstra/commit/53b38a7b6390468079fada63a8fc6eea2870a9d2): `App\Schema\{SchemaIdentifiers,SchemaRegistry,SchemaBuilder,SchemaRequirementsBackend}`,
  `App\Extensions\SchemaControllerExtension` (on `ContentController`), `Requirements_Backend` swapped via Injector in `mysite.yml`.
  Contributors implement `provideSchemaEntities(): array` (`Perso`, `ElementContentSection`); `updateSchemaGraph(array &$graph)` hook on the current controller.
  `Page.ss`/`ElementContentSection.ss`/`SlugHolderPage_Perso.ss` no longer emit schema; `UrlifyExtension::BreadcrumbListSchema()` removed.
  `PageSchemaExtension` is now a static facade (still used by `lerni/jobpostings`), no longer a Page extension.
  Verified: home + Perso detail emit one `@graph` with resolving `@id`s. FAQ path only smoke-tested (no FAQ data locally).
- 2026-10-09 (Copilot): `JobPosting` (vendor/lerni/jobpostings) now implements `provideSchemaEntities()` (+ `buildJobPostingSchema()`; `JobPostingSchema()` kept for BC); `$JobPostingSchema.RAW` removed from the package and theme templates. Breadcrumbs: `UrlifyExtension::getBreadcrumbItems()` is the single source for the HTML trail and the schema BreadcrumbList; `SlugHolderPage_Perso.ss` renders `{$Breadcrumbs}` inside `<% with $CurrentItem %>` (was holder-only before).
- Open (vendor change needs commit/release in `kraftausdruck/jobpostings`). Step 7 (Rich Results Test) and 8 (tim-schema removal) pending.
- 2026-10-10 (Copilot): BlogPost → `og:type=article` via native `Page::getOGType()` (beats extension method order) + `article:*` getters on `BlogPostExtension` (fork's `OGArticle` builder calls all six). `BlogPostExtension::provideSchemaEntities()` emits `BlogPosting` (`#article`; author/publisher → `#organization`, no person authors). `SchemaControllerExtension` now also asks the page itself for entities; WebPage `datePublished` prefers `PublishDate`. Twitter card stays off (X falls back to OG). Blog holder `CollectionPage` not done.
- 2026-10-10 (Copilot): `JobPosting` (vendor/lerni/jobpostings) `hiringOrganization` is now a bare `{"@id": #organization}` reference (full node lives once in the graph); standalone `JobPostingSchema()` removed. `PageSchemaExtension` facade has no callers anymore.
- 2026-10-14 (Copilot, after reviewing schema-manager v2.0; committed in [4680d81](https://github.com/lerni/ootstra/commit/4680d81fddef6c98d1696d3453afcb45a1f9f5a7)): `SchemaRequirementsBackend` replaced by `App\Schema\SchemaResponseMiddleware` (Director middleware; survives other `Requirements_Backend` swaps). `updateSchemaGraph` hook now runs on the controller registered via `SchemaRegistry::setHookOwner()`. FAQ aggregation: all `ElementContentSection`s of a page share `<page>#faq` (current page first, so virtual elements belong to the rendering page) and `SchemaRegistry` appends `FAQPage.mainEntity` lists instead of overwriting; FAQPage `isPartOf` → `#webpage`. Verified merge via registry; no FAQ content locally.
- 2026-12-19: Reviewed [schema-manager changes since v2.0.0](https://github.com/DorsetDigital/silverstripe-schema-manager/compare/v2.0.0...0c93281519698a4a00f2306c738323d5a97e614d). Most useful follow-up is the optional [Blog index CollectionPage/ItemList](https://github.com/DorsetDigital/silverstripe-schema-manager/pull/33): build the list from the actually rendered `PaginatedList`, with distinct IDs for filtered/paginated views, omit empty lists and exclude RSS. Adapt rather than copy: retain our graph/IDs, ensure canonical page identity matches the view, and update `VideoSchemaBuilder`, which currently looks specifically for `WebPage`. Validate visible items, pagination, filters, links and video together before adopting.
- The [ISO 8601 date change](https://github.com/DorsetDigital/silverstripe-schema-manager/pull/29) is largely covered for our WebPage and BlogPosting dates; audit other providers and timezone handling before considering a shared formatter. Its [ItemList fix](https://github.com/DorsetDigital/silverstripe-schema-manager/pull/30) is relevant if lists are added: do not emit `ItemList.isPartOf`. The [real-estate builders](https://github.com/DorsetDigital/silverstripe-schema-manager/pull/34) are project-specific, not needed in the boilerplate.
- The experimental [published-page renderer and public-origin override](https://github.com/DorsetDigital/silverstripe-schema-manager/pull/35) target standalone/headless generation; defer unless that use case arises. Any adaptation must isolate and restore registry/hook state and handle canonical URLs consistently across all providers, including images and detail items. CMS translations and CMS 5 compatibility changes do not warrant a port here. This was a source review only; no new implementation or runtime validation.
- 2026-12-19: Implemented `CollectionPage` + `ItemList` for canonical base views of `Blog` (`BlogControllerExtension::afterCallActionHandler` on unfiltered `index` without `start`, using `PaginatedList()`) and `HolderPage::provideSchemaEntities()` (from `Items()`, skipped when `?tags=` is active), via `SchemaBuilder::itemList()` and `SchemaIdentifiers::itemListId()`. Filtered/paginated views canonicalise to the base URL and stay `WebPage` so no view claims a conflicting `mainEntity` for `#webpage`. Updated `VideoSchemaBuilder::pageUrl()` to accept `CollectionPage` alongside `WebPage`. Fixed `SchemaRegistry` list-merging (replace list arrays wholesale instead of `array_replace_recursive` keeping trailing items) and skipped JSON-LD injection on `>= 400` responses in `SchemaResponseMiddleware`. Verified `/news`, `/news?start=1`, `/news/archive/2026`, 404 responses, `SchemaRegistry` list replacement, and `VideoSchemaBuilder::pageUrl()` locally (`HolderPage` unverified against live DB as none exists locally).
- 2026-12-19: Removed `ContentPart.FAQTitle` (DB field, CMS field, i18n keys) so FAQ schema uses the visible `Title` directly (`ElementContentSection::provideSchemaEntities()` skips empty titles/answers and hidden titles in `NumberedList`/`Textblocks`).
