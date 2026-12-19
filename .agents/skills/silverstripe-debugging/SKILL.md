---
name: silverstripe-debugging
description: 'Use for local Silverstripe debugging: trace requests and SQL (debug_request, showqueries), inspect templates (showtemplate), performance (execmetric), logs and configuration (config:dump, /dev/config), or troubleshoot SapphireTest database errors (ss_tmpdb_*). Inspect ORM data, content, translations and schema with silverstripe-local MCP or SSShell.'
---

# Debugging the local Silverstripe site

Run commands from the project root inside the web container. Reproduce the problem on
`DDEV_PRIMARY_URL`. Keep debug URLs local. Filter `silverstripe.log` by time and error
and redact sensitive values before quoting any output. Use `silverstripe-docs` for API details.

## Read-only lookups with silverstripe-local MCP

When connected, check the available tools and use a matching read tool before starting SSShell:

| Question | Read tool |
| --- | --- |
| Which fields and relations does a class expose? | `describe_dataobject_schema` |
| Which records match a filter? | `query_silverstripe` with an allowed concrete class |
| What does a page render? | `list_page_urls` for class and ID, then `get_page_content` |
| Where does text appear? | `search_site_text` |
| Which translations are available? | `list_translations` |

Treat MCP task tools as writes, including `manage_*`. Never use them for inspection.
Only invoke them for explicitly authorised changes. If MCP is unavailable or the query
exceeds the read tools' scope, use the CLI workflow below.

## Inspect ORM data with SSShell

The **SilverStripe Shell** VSCode task starts an interactive REPL with shortcuts such as
`Image`, `Member` and `SiteTree`. For agent queries, pipe input directly to the CLI with
`-n --no-pager --no-color` to avoid interactive prompts, paging and ANSI output. Add `-r`
for `var_export`-style results. Use fully qualified names when piping. In this setup,
`use` imports in heredocs can produce duplicate-name errors even with an alias.
Prefer counts or a limited set of fields. Keep queries read-only unless the task requires writes.

```bash
echo 'SilverStripe\CMS\Model\SiteTree::get()->count()' | php ./vendor/bin/ssshell -n --no-pager --no-color
```

For multiple statements, quote the heredoc delimiter to prevent shell expansion:

```bash
php ./vendor/bin/ssshell -n --no-pager --no-color <<'PHP'
$images = SilverStripe\Assets\Image::get()->limit(5);
$images->column('ID');
PHP
```

## Debugging URL parameters

Prefer `sake` or SSShell for checks that do not require an HTTP request. For page-level
diagnostics, start with `curl`, e.g. `curl -fsS "${DDEV_PRIMARY_URL%/}/?execmetric=1"`.
Use `&` instead of `?` if the URL already has a query string. Use a browser or Playwright
when rendering, JavaScript, interaction or an existing authenticated browser session is
required. Recheck the original request without debug flags.

### Requests, templates and classes

| Parameter | What it does |
| --- | --- |
| `?flush` | Flush Silverstripe caches and rebuild manifests. Requires dev mode or appropriate permissions. |
| `?showtemplate=1` | Show compiled templates with line numbers. The installed template engine checks `ADMIN` permission. |
| `?debug=1` | Show the CMS page record, class and link chosen for the request. |
| `?debug_request=1` | Trace routing, handler matches and controller dispatch. |
| `?debugfailover=1` | Show which failover class supplies methods for a `ModelData` instance. |
| `?isDev=1` | Legacy flag. The installed framework ignores it for environment selection. Check local `SS_ENVIRONMENT_TYPE` instead. |

### Performance and database queries (dev mode)

| Parameter | What it does |
| --- | --- |
| `?execmetric=1` | Show server-side execution time and peak memory usage for this request. |
| `?showqueries=1` | List SQL statements to spot repeated queries. |
| `?showqueries=inline` | Show SQL with approximate parameter substitution. Values may contain sensitive data. |
| `?showqueries=backtrace` | Include inline values and a call stack for each query to locate its caller. |
| `?previewwrite=1` | Preview detected mutable SQL without executing it. Other side effects can still occur. |

For a slow page, warm the cache first. Compare several `?execmetric=1` requests before and
after the change using the same page and login state. Trace SQL separately: flushing caches,
printing queries and generating backtraces distort timings. Use one `showqueries` value per request.

## Local CLI commands and browser reference

Agents use the matching CLI-backed VSCode task per `AGENTS.md` or prefix the arguments
below with `php ./vendor/bin/sake`. Builds can modify the database.

`DevelopmentAdmin.allow_all_cli` defaults to `true`: development commands such as
`db:build` can run without a CMS login. This controls command access only. In SSShell,
`Security::getCurrentUser()` can be `null` and `Permission::check('ADMIN')` can be `false`.
When debugging permissions, check the intended member explicitly.

Browser routes are listed for reference. In `app/_config/mysite.yml`, `Only: environment: 'live'`
restricts `DevelopmentAdmin.deny_non_cli: true` to live sites. In local dev these routes are
available subject to the usual permissions and confirmation prompts. This is independent of
the `?isDev=1` query parameter, which does not switch the configured environment.

| CLI arguments | Browser reference | Purpose |
| --- | --- | --- |
| `db:build` | `/dev/build` | Update the database schema. The local build task also passes `--flush`. |
| `db:build --flush --quiet` | `/dev/build?flush&quiet=1` | Flush caches and build with only errors displayed. |
| `db:build --no-populate` | `/dev/build?no-populate=1` | Build tables without running `requireDefaultRecords()`. |
| `config:dump` | `/dev/config` | Inspect resolved configuration. |
| `config:audit` | `/dev/config/audit` | Find configuration properties missing PHP definitions. |
| `tasks` | `/dev/tasks` | List available build tasks. |

## PHPUnit database permissions

Only for the local DDEV test database error `Access denied for user 'db'@'%' to database 'ss_tmpdb_*'`,
review `.ddev/mysql/grant_test_privileges.sql` and confirm permission to change grants before running:

```bash
mysql -h db -u root -proot < .ddev/mysql/grant_test_privileges.sql
```

Rerun the failing test and report the result.
