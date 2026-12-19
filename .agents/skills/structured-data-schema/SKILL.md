---
name: structured-data-schema
description: 'Use for schema.org structured data, JSON-LD and rich results in Silverstripe: spatie/schema-org, SchemaRegistry, SchemaBuilder, SchemaIdentifiers, VideoSchemaBuilder, provideSchemaEntities(), updateSchemaGraph, @id links, @graph merging and shots.cjs JSON-LD diffs. Covers WebPage, Organization, BlogPosting, FAQPage, VideoObject, Service, Product and Offer markup.'
---

# Structured data in Silverstripe

Keep all project JSON-LD in the request's shared `@graph`. Never add raw
`<script type="application/ld+json">` tags to `.ss` templates or serialise a second graph.
Use data that matches the rendered page. Omit unavailable optional properties and skip
entities that lack the data needed to describe them accurately.

## Choose where to contribute

- `app/src/Extensions/SchemaControllerExtension.php` collects page, detail item and Elemental
  contributions. For a page, model, extension or element, implement `provideSchemaEntities()`
  returning an iterable of `Spatie\SchemaOrg\BaseType` objects or node arrays. Prefer
  `Spatie\SchemaOrg\Schema` factories. Return `[]` when there is nothing to contribute.
- For detail pages below a holder, check that the controller calls `registerSchemaForItem()`
  after resolving the item. Use the item's absolute URL. For linked elements use the page
  being rendered. See `app/src/Models/Perso.php` and `app/src/Elements/ElementContentSection.php`.
- `app/src/Schema/SchemaBuilder.php` builds the shared organization, website, page and
  breadcrumb nodes. Reuse these nodes across providers. See `app/src/Extensions/BlogPostExtension.php`
  for an article linked to its publisher.
- `VideoSchemaBuilder.php` already scans rendered YouTube iframes, deduplicates video IDs
  and links available `VideoObject` nodes through `WebPage.video`. Check this path before
  adding video providers, especially when a page combines multiple video sources.
- For changes that need the complete graph, implement `updateSchemaGraph(array &$graph)`
  on a controller extension. Modify the supplied list directly. `SchemaResponseMiddleware.php`
  registers videos, obtains the final graph through this hook and injects it into the HTML head.

## Link and merge nodes

Use `App\Schema\SchemaIdentifiers` for stable absolute IDs. Reuse `organizationId()`,
`websiteId()`, `webPageId($url)`, `articleId($url)` and `breadcrumbId($url)`. For a new
entity use `forUrl($url, 'fragment')` with a stable, distinct fragment per entity.
Link to existing nodes by `@id`. For example, inside a provider using `Schema` and
`SchemaIdentifiers`, with `$url` set to the subject's absolute URL:

```php
$article = Schema::blogPosting()
    ->setProperty('@id', SchemaIdentifiers::articleId($url))
    ->publisher(Schema::organization()->setProperty('@id', SchemaIdentifiers::organizationId()));
```

- Return the primary page or detail entity **first**, with an `@id`. The controller sets
  `WebPage.mainEntity` to that ID and supplies the reverse `mainEntityOfPage` link if absent.
  Element contributions stay secondary. Order matters when returning related entities.
- `SchemaRegistry.php` removes each top-level `@context` and merges matching `@id` values
  with `array_replace_recursive`. Later values win at matching keys, including numeric list
  indexes. Collect complete lists deliberately. `FAQPage.mainEntity` is special: questions
  from sections sharing the same ID are appended. Nodes without an ID are appended separately.

## Verify the rendered graph

Follow the `visual-regression` skill for capture options. Choose unused labels and replace
`/` with the affected paths, including an unaffected control page when practical.

```bash
# Before editing
node .ddev/scripts/shots.cjs capture local schema-before --urls=/ --viewports=desktop
# After editing
node .ddev/scripts/shots.cjs capture local schema-after --urls-from=schema-before --viewports=desktop
node .ddev/scripts/shots.cjs compare schema-before schema-after
jq '.pages[] | select(.findings.jsonld) | {path, viewport, changes: .findings.jsonld}' screenshots/compare/schema-before__vs__schema-after/results.json
```

Review `minor` results too: JSON-LD alone can change with zero pixel difference. The comparison
normalises origins and matches nodes by `@type` and `@id`, ignoring graph order. Inspect raw
`jsonld` in `screenshots/<label>/<viewport>/<slug>.json` for the actual host, context, duplicate
IDs, missing links and unexpected extra scripts. Confirm the primary entity, reverse link and
expected secondary nodes. A clean diff alone cannot establish schema validity.
