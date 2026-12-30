# Silverstripe project instructions

## Agent rules

- Inspect `git status --short` before editing. Preserve staged, unstaged and untracked
  work. Integrate with existing edits and keep the diff focused. Never revert, rename,
  delete or reformat unrelated work.
- **Ask before every `gh` invocation (including reads) and every Git write.** This includes
  staging, commits, tags and pushes. Show the diff before requesting commit approval.
- **Never run `PopulateTask`**, including via CLI, HTTP, MCP and editor tasks. It can
  truncate local data. Never bypass or disable the guards in `.agents/hooks/`.
- **Never run deployment scripts, Deployer, remote SSH, deployment unlocks or remote
  database/asset transfers**, including through editor tasks. Reading configuration is
  allowed. Only access public test/live pages for explicitly requested read-only comparisons.
- Keep temporary work, patches and scratch clones in `.scratch/` under `/var/www/html`.
  Files outside the workspace may disappear when containers are recreated. Preserve
  `_manifest_exclude` markers: they prevent Silverstripe from discovering scratch modules.
- Treat `.env`, `.secrets/`, dumps, uploads and logs as sensitive. Keep credentials and
  personal data out of responses, specs, screenshots and commits. Never upload project
  files or database content to external services without explicit user authorisation.
- Default to read-only local database inspection. Limit writes to those required by the task.
- Prefer existing dependencies and native APIs. Avoid unrelated Composer/npm updates,
  lockfile churn and broad dependency upgrades during troubleshooting.

## Project and skills

This Silverstripe CMS recipe uses Elemental blocks, DDEV and a Vite theme. Check
`composer.json` for constraints and autoloading, `composer.lock` for resolved PHP packages
and `themes/default/package.json` for frontend scripts. Verify version-specific behaviour
against installed source. See `README.md` for project setup.

Maintain shared skills in `.agents/skills/`. Claude and GitHub use symlinks to these
directories. If skill loading is unavailable, read the relevant `SKILL.md` directly.

- `prompt-spec`: for non-trivial work, create or refine a spec in `.prompts/tasks/`.
  Follow the skill for drafts, `NEXT.md`, completion and commit trailers. Never edit `app/todo`.
- `silverstripe-docs`: consult local docs for Silverstripe APIs, ORM, extensions, forms,
  configuration, templates, tests and upgrades.
- `elemental-block`: use when adding or changing Elemental blocks. Check page allowlists,
  CMS fields, ownership, templates, styles, translations and fixtures together.
- `modern-web-guidance`: consult first for HTML, CSS and client-side JavaScript work.
  The web image provides the CLI; `.mwgrc` defines project policy.
- `silverstripe-debugging`: read-only `silverstripe-local` MCP lookups, SSShell, request
  tracing, SQL, logs and test DB issues.
- `structured-data-schema`: use for schema.org and JSON-LD. Contribute entities through
  `provideSchemaEntities()` and `SchemaRegistry`. Never add JSON-LD script tags to templates.
- `visual-regression`: screenshots and page comparisons using `.ddev/scripts/shots.cjs`.
  Store captures under `screenshots/` and review relevant diffs.

## Running commands

- Work in the DDEV web container, preferably via the VSCode devcontainer. Run commands
  directly there. From the host use `ddev` commands or `ddev exec` for container tools.
  Use `DDEV_PRIMARY_URL` for the local site, with `/admin` for the CMS.
- **Prefer the CLI whenever it can answer the question or complete the task.**
  Check `.vscode/tasks.json` first. For an allowed operation with a matching CLI task, use
  `run_task` when available. Otherwise run the equivalent command, preserving the task's
  working directory, arguments and environment. Agent rules above always apply.
- For Silverstripe builds, configuration inspection/audits and task discovery or execution,
  use the matching CLI-backed VSCode task or `php ./vendor/bin/sake`.
- For local HTTP diagnostics, start with `curl` and the relevant query parameters.
  Use a browser or Playwright when the check needs rendering, JavaScript, interaction
  or an existing authenticated browser session.
- Silverstripe grants CLI admin-level access to development commands by default
  (`DevelopmentAdmin.allow_all_cli: true`). This does not log in an admin member or
  grant `ADMIN` to application code. Test user permissions with the intended member.
- For supported read-only lookups, use `silverstripe-local` MCP when available before
  starting SSShell. Treat MCP task tools as writes. For piped SSShell queries use
  `php ./vendor/bin/ssshell -n --no-pager --no-color` with fully qualified names.
  See `silverstripe-debugging` for examples.
- After schema, class discovery or config changes run **db:build - local**
  (`php ./vendor/bin/sake db:build --flush`). Method-only changes need no rebuild.
- Use **npm prod** for production builds. An active **npm watch** handles local source
  changes automatically. Use **composer vendor-expose** when exposed assets need refreshing.

## Project conventions

### PHP and Silverstripe

- When interpreting YAML, read the enclosing document header (`Only`, `Except`, ordering).
  Verify the effective configuration in the relevant local environment. Use SSShell for
  individual values (`MyClass::config()->get('key')`) or `php ./vendor/bin/sake config:dump`
  for the full configuration (CLI equivalent of `/dev/config`).
- Follow PSR-12 and existing patterns under `app/src/` (`App\`). Use `self::class`
  instead of `__CLASS__`. For default 255-character fields use `'Varchar'`; specify
  a size only when different, e.g. `'Varchar(50)'`.
- Follow nearby classes in `Controller/`, `Models/`, `Extensions/`, `Elements/`,
  `Tasks/`, `Admin/` and `Utility/`. Prefer framework extension points. Never rely on
  permanent edits to `vendor/`.
- In dev, `DbBuildIdeHelperExtension` generates `silverstripe-cache/ide-helper.stub` on
  `db:build`. Avoid redundant `@method` tags for ORM relations and injected methods.
  Declare `@extends Extension<Owner>` on extensions using the actual owner class.
- For new Elemental blocks extend `BaseElement` in `app/src/Elements/` and add the
  matching template under `themes/default/templates/App/Elements/`. Follow Silverstripe's
  namespace hierarchy in `app/templates/` and `themes/default/templates/`.
- Consider Versioned stages, ownership, permissions and publishing when changing relations.
  Avoid repeated ORM queries in loops and template getters. Validate input, handle errors
  and preserve template escaping.
- Silverstripe can discover top-level directories containing `_config/` or `_config.php`
  independently of Composer requirements. Keep modules intended to load outside `.scratch/`.

### Internationalisation

- Use `_t()` in PHP and `<%t ... %>` in templates for user-facing strings. Write English
  defaults, e.g. `_t(self::class . '.HowTitle', 'What is shown?')`. Use `.NameDescription`
  for descriptions and uppercase field keys such as `.TITLE`.
- The default locale is `de_CH`. Add translations only to `app/lang/de_CH.yml` and only
  when the German text differs from the English default.

### Frontend

- Edit `themes/default/src/` and build through Vite. Keep generated `dist/` files out of
  manual edits. Follow existing PostCSS patterns in `themes/default/src/css/`.
- Use nested CSS with short semantic child class names (`.trigger`, `.icon`, `.count`) and
  `--` for variants/states (`thing--variant`). Avoid BEM `__` element prefixes.
- Use semantic custom properties from `_variables.css`, OKLCH colours, `color-mix()` and
  relative `oklch(from ...)` for variations. Use `--lh` for vertical rhythm and `--spacing`
  or `clamp()` for horizontal spacing.
- Reuse `_custom-media.css` breakpoints and `_mixins.css` patterns. Preserve focus-visible
  outlines, visually hidden text and reduced-motion support.

## Code quality and completion

- Follow `.editorconfig` and the applicable formatter configuration. After all edits to
  a file, run only the checks relevant to that file:
  - PHP: run from `/var/www/html`: `php ./vendor/bin/php-cs-fixer fix --no-interaction --config=.php-cs-fixer.dist.php --path-mode=intersection <file>`
    on each modified project file (avoiding wrong-CWD config lookup and interactive prompts).
    Respect `.php-cs-fixer.dist.php` exclusions. Never format `vendor/`.
  - Check PHP diagnostics with `get_errors({ filePaths: [...] })` when available, otherwise
    use `phpactor worse:analyse <file>` (experimental). Fix issues introduced by the change
    and report unrelated existing diagnostics separately.
  - Biome: after editing, run `biome check --write <file>` for JS/TS/JSON
    in `themes/default/src/` and `biome lint <file>` for YAML in `app/`.
- Run targeted tests for changed behaviour. PHPUnit uses `phpunit.xml.dist`; PHPCS uses
  `phpcs.xml.dist`. See `silverstripe-debugging` for local PHPUnit database permission errors.
- Verify frontend changes in a browser at relevant viewport sizes. Check keyboard focus,
  `prefers-reduced-motion` and `prefers-contrast` where applicable.
- Review the final diff and status, including new files, for unintended changes. Update
  the associated spec and report what changed, checks performed and anything unverified.
