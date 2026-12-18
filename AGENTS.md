# Instructions for Silverstripe Project

## Agent Rules
- **NEVER run `git commit`, `git push`, `git tag`, or any git write operation without explicit user permission.** Prepare changes, show diffs, and wait for the user to approve before committing.
- Never ever consider using deployment scripts or push & pull data to environments managed by deployer.
- **Only the workspace (`/var/www/html`) survives a DDEV/devcontainer restart.** `~`, `/tmp` and global npm/apt installs are wiped on rebuild. Keep work files, scratch clones and patches inside the project (untracked, e.g. `.scratch/`) and never rely on them outside the workspace. `.scratch/` is a temp folder and is safe for clones of other projects/modules (even with `_config/`): its `_manifest_exclude` file keeps Silverstripe's manifest from scanning it. Never delete that marker file, and never create modules intended to be loaded there (see Module discovery).

## Prompt Specs (`.prompts/`)
- Non-trivial tasks get a versioned spec under `.prompts/tasks/NNNN-slug.md` (see `.prompts/README.md` and `.prompts/templates/feature-spec.md`). Refine the spec in place as the task evolves instead of losing prompt history to chat scrollback.
- Reference the spec from the commit message, e.g. `Prompt-Spec: .prompts/tasks/0042-add-custom-silverstripe-block.md`.
- `.prompts/` is excluded from deploys via `clear_paths` in `deploy.php` — it stays in git but never ships to test/live.

## Idea Backlog (`NEXT.md`)
- `NEXT.md` at the repo root holds half-baked ideas/prompts that haven't been spec'd out yet — agents may append to it when a tangential idea surfaces during other work.
- When work actually starts on an item, create `.prompts/tasks/NNNN-slug.md` from it and delete the line from `NEXT.md` — one source of truth, no dual-maintenance.
- `app/todo` is separate: the user's own notes, agents never write to it.
- Like `.prompts/`, `NEXT.md` is excluded from deploys via `clear_paths` in `deploy.php`.

## Project Overview
This is an opinionated Silverstripe CMS project that provides a ready-to-run, build & deploy CMS instance. It uses:
- **Silverstripe CMS** with Elemental blocks
- **DDEV** for local development environment
- **VSCode devcontainer** (recommended) - runs inside DDEV's web container with all extensions and tasks for common operations (work inside devcontainer)
- **VITE** frontend builds with laravel-vite-plugin
- **PHP Deployer** for deployment automation

## Project Structure
```
/
├── .ddev/                     # DDEV configuration
├── .devcontainer/             # Devcontainer configuration
├── .vscode/                   # VSCode settings and tasks
├── .prompts/                  # Versioned task prompt specs (not deployed)
├── .scratch/                  # Untracked temp/work files
├── app/                       # Silverstripe application code
│   ├── _config/               # YAML configuration
│   ├── src/                   # PHP classes
│   └── templates/             # App templates
├── deploy/                    # Deployment configuration
├── public/                    # Web root
│   ├── assets/                # Uploaded files
│   └── index.php              # Entry point
├── themes/default/            # Theme files
│   ├── src/                   # Source files for build
│   ├── dist/                  # Built assets
│   ├── templates/             # Theme templates
│   ├── package.json           # NPM packages
│   └── vite.config.js         # Build configuration
└── vendor/                    # Composer dependencies
```

## Development Environment

### Devcontainer Setup (Recommended)
This project uses a devcontainer that runs inside DDEV's web container:
- Open workspace in VSCode → Command Palette → "Dev Containers: Reopen in Container"
- Devcontainer automatically starts DDEV and installs npm packages
- All extensions (PHP Intelephense, Biome, Log Viewer, Xdebug, etc.) run inside the container
- Commands run directly without `ddev` prefix (e.g., `composer install`, `sake db:build`)
- VSCode tasks work seamlessly inside the container

### DDEV CLI (Without Devcontainer)
- Prefix all commands with `ddev` (e.g., `ddev composer install`, `ddev sake db:build`)

### DDEV Configuration
- DDEV project name matches folder name by default
- Default URLs:
  - **Local main URL**: `https://{projectname}.ddev.site` where `{projectname}` = folder name
  - Admin: https://{projectname}.ddev.site/admin (admin/password)
  - phpMyAdmin: https://{projectname}.ddev.site:8037
  - Mailpit: https://{projectname}.ddev.site:8026

### Common Tasks (prefer VSCode tasks over terminal commands)
**IMPORTANT**: When a VSCode task exists for an operation, agents MUST use the `run_task` tool instead of running the equivalent command in the terminal. Check the available workspace tasks before running commands manually.

#### DDEV Management (magenta tasks)
- `ddev log web` - View web container logs
- `ddev xdebug on/off` - Enable/disable Xdebug

#### Silverstripe Development (blue tasks)
- `db:build - local` - Rebuild database schema (runs `sake db:build --flush` in devcontainer, `ddev sake db:build --flush` from host)
- `ssshell` - Interactive Silverstripe REPL (Psy Shell) for database queries and debugging
- `composer install` - Install PHP dependencies
- `composer update` - Update PHP dependencies
- `composer vendor-expose` - Expose vendor assets

#### Frontend Development (green tasks)
- `npm install & update browser data` - Install npm packages
- `npm audit fix` - Fix npm security vulnerabilities
- `npm watch` - Start Vite watcher
- `npm prod` - Production build
- `clean '/hot' (Vite watcher)` - Remove Vite hot reload file
- If `npm watch` is already running, changes are picked up automatically - no need to run `npm prod`

#### Deployment (cyan tasks)
- `deploy test/live` - Deploy to test/live environment
- `ssh test/live` - SSH into remote servers
- `download database from live` - Sync database from live
- `download assets from live` - Sync assets from live
- `dep releases test/live` - Show deployment history
- `deploy:unlock test/live` - Unlock stuck deployments

### Environment Variables
- Local development uses environment variables from `.ddev/config.yaml`
- Sensitive variables should be added to `.env` (not in git)
- Required for full functionality:
  - `APP_GOOGLE_MAPS_KEY` - Google Maps API key
  - `SS_NOCAPTCHA_SITE_KEY` - reCAPTCHA site key
  - `SS_NOCAPTCHA_SECRET_KEY` - reCAPTCHA secret key

## Code Organization

### Silverstripe Specifics
- Default locale: `de_CH` (set in `app/_config.php`)
- Logging to `silverstripe.log`
- Block-based page building with Elemental
- **`$db` field types**: `Varchar` already defaults to 255 characters, so always write `'Varchar'`, never `'Varchar(255)'`. Only specify a size when it differs, e.g. `'Varchar(50)'`
- **Module discovery**: Silverstripe's `ManifestFileFinder` treats *any* top-level directory containing a `_config/` folder (or `_config.php`) as a module — independent of whether it's `require`d in composer.json. Useful for bootstrapping new modules: drop a directory with a `_config/` folder at project root and Silverstripe picks it up after `db:build --flush`, no composer wiring needed until you're ready to extract it as a proper package

### Internationalization (i18n) Guidelines
- **Always use `_t()` in PHP and `<%t ... %>` in templates** for user-facing strings, never hardcode text
- **English as default**: Write default strings in English within `_t()` functions
- **Minimal translations**: Only add translations to `app/lang/de_CH.yml`
- **Naming convention**: `_t(self::class . '.HowTitle', 'What is shown?')` — use `.NameDescription` or `.FIELDNAME` (uppercase for fields). Only translate to `de_CH.yml` if the German differs from the English default (skip common anglicisms)

### PHP Requirements
- **PHP Version**: As specified in composer.json
- **Silverstripe**: Version as specified in composer.json like ^6 (latest stable)
- **Framework**: Uses `silverstripe/recipe-core` and `silverstripe/recipe-plugin`
- **Autoloading**: PSR-4 with `App\` namespace mapping to `app/src/`
- **Always use `self::class`** instead of `__CLASS__` for all class name references

### Composer Configuration
- **Minimum Stability**: dev (with prefer-stable: true)
- **Exposed Assets**: Automatically exposes theme dist files, vendor icons, and app assets (`ddev composer vendor-expose`)
- **Project Type**: `silverstripe-recipe` for recipe-based installation

### Frontend Build Process
- **Vite** configuration in `themes/default/vite.config.js`
- Source files in `themes/default/src/`
- Built files output to `themes/default/dist/`
- PostCSS processing (`themes/default/postcss.config.js`), JavaScript bundling, asset optimization

### CSS Architecture & Patterns
- **Modern CSS approach**: Uses CSS custom properties (variables), custom media queries, and PostCSS mixins
- **Color system**: OKLCH color format `oklch(lightness chroma hue)` for better perceptual uniformity and alpha support, use `color-mix()` and follow OKLCH color format `oklch(from ...)` for dynamic color variations
- **Responsive design**: Custom media queries defined in `custom-media.css` (e.g., `--cm-l-plus`, `--cm-xl-neg`)
- **Typography**: Modular scale using `--lh` (line-height) units for consistent vertical rhythm and spacing in general, for horizontal spacing see also `--spacing` or `clamp()` in `themes/default/src/css/variables.css`
- **CSS Reset**: Custom reset based on Andy Bell's modern CSS reset (`uni-sani-reset.css`)
- **Accessibility**: Focus-visible outlines, prefers-reduced-motion support, visually-hidden utility class
- **PostCSS mixins**: Reusable patterns for buttons, dropdowns, sliders, and arrow decorations in `mixins.css`
- Use `var(--variable-name)` for colors, spacing, and typography
- Use semantic CSS custom properties (e.g., `--link-color`, `--text-color`) over direct color values

## File Conventions

### PHP Files
- Follow Silverstripe conventions and PSR-12 standards
- Namespace: `App\` for application code
- Controllers in `app/src/Controller/`
- Models in `app/src/Models/`
- Extensions in `app/src/Extensions/`
- Elements in `app/src/Elements/`
- Tasks in `app/src/Tasks/`
- ModelAdmin in `app/src/Admin/`
- Utilities in `app/src/Utility/` (namespace `App\Utility`)

### Templates
- Silverstripe `.ss` template format
- App templates in `app/templates/`
- Theme templates in `themes/default/templates/`
- Follow Silverstripe template hierarchy with namespace

### Environments
- **dev**: Local DDEV environment
- **test**: Staging server
- **live**: Production server

## Common Patterns

### Code Changes:
- Include proper error handling and validation
- Run `db:build` after schema changes (new classes, database fields, config changes)
- New methods don't require db:build - they're discovered automatically
- Use SSShell for testing ORM queries

### Frontend Changes:
- Consult the `modern-web-guidance` skill (`.agents/skills/modern-web-guidance/SKILL.md`) before implementing new UI components, CSS layouts/animations, forms, or client-side JS; the `modern-web-guidance` CLI is installed globally in the devcontainer (`.mwgrc` configures project policy)
- Use Vite for builds: `npm --prefix themes/default run build`
- Follow OKLCH color format and existing CSS patterns
- Maintain responsive breakpoints from `custom-media.css`
- Preserve vertical rhythm with `--lh` based spacing
- Test with `prefers-reduced-motion` and `prefers-contrast`

### New Elements:
- Extend `BaseElement` in `app/src/Elements/`
- Create template in `themes/default/templates/App/Elements`
- Follow existing element patterns

## Debugging

### Tools & Extensions
- **Log files**: `silverstripe.log` in project root
- **VSCode PHP Debug**: Extension with provided launch configuration
- **Mailpit**: Catches all emails in development at https://{projectname}.ddev.site:8026
- **PHPActor**: Static analysis tool integrated in devcontainer, shows problems in VSCode Problems tab

### PHPActor - Static Analysis for Agents
**PHPActor provides real-time static analysis visible through VSCode's Problems panel**

Agents can access these insights using the `get_errors` tool to:
- Detect missing imports, unused imports, or incorrect class names
- Identify missing return types or docblock annotations
- Find undefined properties or methods
- Catch type mismatches and parameter issues
- Validate PSR-12 compliance and best practices

**Agent Usage:**
- Call `get_errors()` without parameters to see all workspace errors
- Call `get_errors({ filePaths: ['/path/to/file.php'] })` for specific file analysis
- Use after code changes to validate correctness
- Fix reported issues to maintain code quality

**Example Issues PHPActor Detects:**
- Missing imports: `Class "TextAreaField" not found`
- Missing return types: `Missing return type void`
- Unused imports: `Name "TextareaField" is imported but not used`
- Missing generics: `Missing generic tag @extends Extension<object>`

### SSShell - Database Inspection Tool
**Interactive REPL that can be piped with FQN for agent use**

- Launch: `php ./vendor/bin/ssshell` (devcontainer) or VSCode task "SilverStripe Shell"
- Launch from host: `ddev php ./vendor/bin/ssshell`
- **Interactive mode**: Provides namespace shortcuts (`Image::`, `Member::`, `Page::`)
- **Piped mode**: Requires fully qualified names (FQN)

**CRITICAL for piped mode - Prevent interactive pager:**
- ✅ **ALWAYS use:** `echo "query" | PAGER=cat php ./vendor/bin/ssshell | cat`
- Without this syntax, large outputs will trigger an interactive pager requiring 'q' to quit
- With this syntax, ANY query works without hanging

**Agent usage examples:**
  - `echo "SilverStripe\Assets\Image::get()->filter('ID', [1357, 716])->column('Name')" | PAGER=cat php ./vendor/bin/ssshell | cat`
  - `echo "App\Models\ReferenzPage::get()->count()" | PAGER=cat php ./vendor/bin/ssshell | cat`
  - `echo "SilverStripe\Security\Member::get()->first()->Email" | PAGER=cat php ./vendor/bin/ssshell | cat`
  - `echo "DNADesign\Elemental\Models\ElementalArea::get()->map('ID', 'OwnerClassName')->toArray()" | PAGER=cat php ./vendor/bin/ssshell | cat`
  - `echo "SilverStripe\CMS\Model\SiteTree::get()->limit(5)->column('Title')" | PAGER=cat php ./vendor/bin/ssshell | cat`

- Exit interactive mode with `exit` or Ctrl+D
- **Note**: Multi-statement queries don't work well when piped

### URL Debugging Parameters
Add these to any URL during development:

**General Debugging:**
- `?flush` - Clear all caches (requires dev mode or admin login)
- `?showtemplate` - Show compiled templates with line numbers (dev mode only)
- `?isDev=1` - Enable dev mode for current session (requires admin login)
- `?debug=1` - Show director/controller operation details
- `?debug_request=1` - Show full request flow from HTTPRequest to rendering
- `?execmetric=1` - Display execution time and peak memory usage

**Database Debugging:**
- `?showqueries=1` - List all SQL queries executed
- `?showqueries=1&showqueries=inline` - Show queries with inline parameter replacement
- `?showqueries=1&showqueries=backtrace` - Show queries with backtrace
- `?previewwrite=1` - Preview INSERT/UPDATE queries without executing

**Class Debugging:**
- `?debugfailover=1` - Show failover methods from extended classes

**Dev URLs:**
- `/db:build` - Rebuild database and manifest
- `/db:build?flush&quiet=1` - Rebuild silently
- `/db:build?no-populate=1` - Build tables without running requireDefaultRecords()
- `/dev/config` - Output Config manifest properties
- `/dev/config/audit` - Audit Config for missing PHP definitions
- `/dev/tasks` - List all available tasks

### Agent Debugging Capabilities
**Agents should actively use these tools when debugging:**

- **Browser + URL parameters**: Use `open_browser_page()` with debug parameters
  - `?showqueries=1` - Inspect actual SQL queries being executed
  - `?debug_request=1` - See full request flow from HTTPRequest to rendering
  - `?showtemplate` - Debug template rendering with line numbers
  - `/dev/config` - Inspect configuration manifest
  - `/dev/tasks` - Browse available tasks
  
- **SSShell queries**: Use piped FQN queries with `PAGER=cat php ./vendor/bin/ssshell | cat`
  
- **PHPActor analysis**: Use `get_errors()` for static analysis and code quality checks
  
- **Log inspection**: Use `grep_search` or `read_file` on `silverstripe.log`

- **Screenshots to disk**: The browser tools can't save files into the container. Playwright + Chromium (plus `pixelmatch`/`pngjs`) are preinstalled globally in the web image (`.ddev/web-build/Dockerfile`). Single shot: `node .ddev/scripts/screenshot.cjs <url> <out.png> [--selector=CSS] [--full-page]`. For custom flows `require` the global module: `require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright')`. Use `ignoreHTTPSErrors: true` and `--no-sandbox`. Convert/crop with ImageMagick (`convert`) if needed.

- **Visual regression / environment comparison** — use `.ddev/scripts/shots.cjs` (run it in the web container, never drive the VS Code browser page by page for this):
  - **Snapshots** go to `screenshots/<label>/` (gitignored): `manifest.json` + `<viewport>/<slug>.png|.json` (status, title, meta, canonical, visible headings, main text, JSON-LD, JS/HTTP errors). Keep several side by side, e.g. `live-2026-11-25`, `test-2026-12-01`, `local-2026-12-02`.
  - **Capture**: `node .ddev/scripts/shots.cjs capture <alias|url> [label]`. Aliases aren't configured separately: `local` = `DDEV_PRIMARY_URL`, remote stages = `define('DEP_<STAGE>_URL', '…')` in `deploy/config.php` (e.g. `DEP_LIVE_URL` → `live`; read statically, never via `dep`). Optional overrides go into `"bases"` in `.ddev/scripts/shots.config.json`, which also holds viewports and hide/mask selectors. Default label `<alias>-<YYYY-MM-DD>`. Pages default to the base URL's sitemap. To compare environments use the same page list: `--urls-from=<label>`. Other options: `--viewports=desktop,mobile,tablet,laptop,1920x1080@2` (`@dpr`), `--filter=<regex>`, `--only=N`, `--urls=/a,/b|file.txt`, `--force` (re-capture pages of an existing viewport), `--max-height=25000`.
  - **Compare** any two snapshots: `node .ddev/scripts/shots.cjs compare <labelA> <labelB>` → `screenshots/compare/<A>__vs__<B>/index.html` (filterable report: A · B · diff thumbnails, findings) + `results.json`. Severity per page/viewport: `error` (capture failed, HTTP status changed, new JS/HTTP errors), `changed` (pixel diff > `--threshold`, default 0.5 %, or text/heading/meta changes), `minor` (small pixel or JSON-LD-only changes), `same`. Both origins and `?m=` cache busters are normalised, so live vs. local URLs don't count as changes.
  - `node .ddev/scripts/shots.cjs list` shows existing snapshots and comparisons.
  - Typical flow after an upmerge: `capture live` → `capture local --urls-from=live-<date>` → `compare live-<date> local-<date>`; read `results.json` (pages with `severity` ≠ `same`) and inspect the diff PNGs of relevant pages with the `view` tool.
  - Rendering is stabilised (cookie banner/BetterNavigator hidden, animations off, reduced motion, lazy images loaded, sliders reset, videos paused on frame 0). Nothing is masked by default: deltas in 3rd-party content (Instagram feed, iframes) are expected and easy to judge, and a broken feed must stay detectable. Use `--mask=<css>` only for ad-hoc runs.
  - If a live/test host is unreachable from the container but works in the browser, compare `dig +short <host>` in the container with `dig +short @1.1.1.1 <host>`. OrbStack/Docker inherit the host's `/etc/hosts` (a stale entry after a server migration caused this once).

**Example agent debugging workflow:**
```bash
# 1. Check for static analysis errors
get_errors({ filePaths: ['/var/www/html/app/src/Models/Player.php'] })

# 2. Open page with query debugging
open_browser_page('https://{projectname}.ddev.site/players?showqueries=1')

# 3. Inspect database state
echo "App\Models\Player::get()->count()" | PAGER=cat php ./vendor/bin/ssshell | cat

# 4. Check logs for errors
grep_search({ query: 'error|warning|exception', includePattern: 'silverstripe.log' })
```

## Extensions and Modules

### Core CMS Extensions
- **Elemental** (`dnadesign/silverstripe-elemental`) - Block-based page building
- **UserForms** (`silverstripe/userforms`) - Form builder with Elemental integration
- **Blog** (`silverstripe/blog`) - Blog functionality with Elemental support
- **LinkField** (`silverstripe/linkfield`) - Modern link field for internal/external links
- **Asset Admin** (`silverstripe/asset-admin`) - Enhanced asset management

### Content & SEO
- **Google Sitemaps** (`wilr/silverstripe-googlesitemaps`) - XML sitemap generation
- **Meta Title** (`kinglozzer/metatitle`) - Enhanced meta title management
- **Canonical URLs** (`dorsetdigital/silverstripe-canonical`) - Canonical URL management
- **Redirected URLs** (`silverstripe/redirectedurls`) - 301 redirect management
- **Robots.txt** (`tractorcow/silverstripe-robots`) - Dynamic robots.txt generation
- **Share Care** (`jonom/silverstripe-share-care`) - Social sharing optimization

### Security & Forms
- **NoCaptcha** (`undefinedoffset/silverstripe-nocaptcha`) - reCAPTCHA integration
- **Klaro Cookie Consent** (`lerni/klaro-cookie-consent`) - GDPR-compliant cookie consent
- **Email Obfuscator** (`axllent/silverstripe-email-obfuscator`) - Email address protection

### Media & Assets
- **FocusPoint** (`jonom/focuspoint`) - Smart image cropping
- **HTML Editor Srcset** (`bigfork/htmleditorsrcset`) - Responsive images in TinyMCE
- **SortableFile** (`bummzack/sortablefile`) - Drag & drop file sorting
- **Select Upload** (`silverstripe/selectupload`) - Enhanced file selection

### Developer Tools
- **Better Navigator** (`jonom/silverstripe-betternavigator`) - Dev toolbar
- **Fail Whale** (`bigfork/silverstripe-fail-whale`) - Better error pages
- **GridField Extensions** (`symbiote/silverstripe-gridfieldextensions`) - Enhanced GridField functionality
- **Text Target Length** (`jonom/silverstripe-text-target-length`) - Content length indicators
- **SomeConfig** (`jonom/silverstripe-someconfig`) - Runtime configuration

### Custom Integrations
- **Tracking** (`lerni/silverstripe-tracking`) - Analytics integration (Google Analytics, Tag Manager)
- **Web Manifest** (`lerni/silverstripe-webmanifest`) - PWA manifest generation
- **Google Maps Field** (`innoweb/silverstripe-googlemapfield`) - Google Maps integration
- **Phone Link** (`firebrandhq/silverstripe-phonelink`) - Phone number formatting
- **Color Palette** (`heyday/silverstripe-colorpalette`) - Color picker fields
- **Embed Field** (`nathancox/embedfield`) - Media embedding with custom attributes

### Utilities
- **Schema.org** (`spatie/schema-org`) - Structured data generation
- **QR Code** (`endroid/qr-code`) - QR code generation
- **vCard** (`jeroendesloovere/vcard`) - Contact card generation
- **iCal** (`eluceo/ical`) - Calendar event generation
- **CommonMark** (`league/commonmark`) - Markdown processing
- **LibPhoneNumber** (`giggsey/libphonenumber-for-php`) - Phone number validation
- **Simple Icons** (`simple-icons/simple-icons`) - Brand icon library

### Development Dependencies
- **Deployer** (`deployer/deployer`) - Deployment automation
- **Populate** (`dnadesign/silverstripe-populate`) - Database seeding and sample content creation
- **SSShell** (`pstaender/ssshell`) - Interactive Silverstripe command line shell (REPL) for debugging, data manipulation, and rapid prototyping. Can be piped with fully qualified class names for agent use.
- **PHPUnit** (`phpunit/phpunit`) - Testing framework

## VSCode Integration
- **Devcontainer** (`.devcontainer/devcontainer.json`) provides complete development environment inside DDEV container
- `.vscode/extensions.json` suggests only `ms-vscode-remote.remote-containers` extension for local installation
- All other extensions (PHP Intelephense, Biome, Log Viewer, Xdebug, etc.) configured in devcontainer `customizations` and install automatically
- Tasks are color-coded by function (magenta=DDEV, blue=Silverstripe, green=npm, cyan=deployment)
- Tasks run inside devcontainer without `ddev` prefix; from host, use equivalent `ddev` commands
- Debug configuration available for PHP debugging (`.vscode/launch.json`)
- Log viewer integration for `silverstripe.log`

When helping with this project, prioritize Silverstripe best practices, DDEV workflow efficiency, and established code patterns. Always use proper i18n translation for user-facing strings.

## Code Quality & Testing
- Follow PSR-12 coding standards for PHP
- **PHP-CS-Fixer** (`.php-cs-fixer.dist.php`) enforces code formatting:
  - `@PSR12` ruleset
  - Short array syntax: `[]` instead of `array()`
  - Ordered imports: grouped by type (`class`, `function`, `const`), sorted by length within each group
  - Remove unused imports
  - Trailing commas in multiline arrays, arguments, parameters
  - Binary/unary operator spacing
  - Blank lines before: `break`, `continue`, `declare`, `return`, `throw`, `try`
  - Single trait insert per statement
  - Method arguments ensure fully multiline when multiline
- **IMPORTANT — After editing PHP files**: Always run `php ./vendor/bin/php-cs-fixer fix <file>` on each modified PHP file to ensure formatting compliance. This is the same fixer that runs on save in VSCode. Run it after all edits to a file are complete, not between individual edits. Run it only on project code. Never run it against files under `vendor/` (e.g. when preparing a PR for a third-party module). Respect the excludes in `.php-cs-fixer.dist.php`.

- **EditorConfig** (`.editorconfig`) enforces consistent coding styles across editors:
  - UTF-8 encoding, LF line endings
  - 4 spaces for PHP, tabs for templates/CSS/SCSS
  - 2 spaces for YAML/JSON/JS
  - Trailing whitespace removal, final newline insertion
- Use PHPUnit for testing (configured in `phpunit.xml.dist`)
  - If DB tests fail with `Access denied for user 'db'@'%' to database 'ss_tmpdb_*'`, grant privileges with `mysql -h db -u root -proot < .ddev/mysql/grant_test_privileges.sql`
- PHPCS configuration available in `phpcs.xml.dist`)
- **Biome** (`themes/default/biome.json` enforces JS/TS/JSON formatting & linting:
  - Tab indentation, single quotes, semicolons always
  - Recommended linter rules enabled
- **IMPORTANT — After editing JS/TS/JSON files** in `themes/default/src/` always run `biome check --write <file>` on each modified file to ensure formatting/lint compliance. This is the same tool that runs on save in VSCode. Run it after all edits to a file are complete, not between individual edits.

## Performance Considerations
- Images use FocusPoint for smart cropping and responsive srcsets
- Assets in themes/default are optimized through Vites build process
- Optimize database queries, especially for Elemental blocks

## Security Best Practices
- Use reCAPTCHA for forms requiring verification
- Email addresses in FE are automatically obfuscated per axllent/silverstripe-email-obfuscator

## Content Management
- Always use i18n (`_t()` in PHP, `<%t %>` in templates) for user-facing strings
- English as default, only add translations to `app/lang/de_CH.yml` when needed
