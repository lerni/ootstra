---
name: silverstripe-debugging
description: 'Use for local Silverstripe troubleshooting: inspect ORM data with SSShell, trace requests and SQL, investigate templates, configuration, logs or test database failures.'
---

# Debugging the local Silverstripe site

Run commands from the project root inside the web container. Reproduce the problem on
`DDEV_PRIMARY_URL`. Keep debug URLs local. Filter `silverstripe.log` by time and error
and redact sensitive values before quoting any output. Use `silverstripe-docs` for API details.

## Inspect ORM data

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

## Trace the failing request

Open the affected local URL with the appropriate parameter using available browser tools or Playwright.

| Symptom | Local diagnostic |
| --- | --- |
| Unexpected routing | `?debug_request=1` for handler matches; `?debug=1` for general debugging |
| Template error | `?showtemplate=1` for compiled templates with line numbers |
| Missing method | `?debugfailover=1` for failover lookup |
| Slow page | `?execmetric=1` for time and memory; `?showqueries=1` for SQL |
| Repeated SQL | `?showqueries=inline` for parameter values or `?showqueries=backtrace` for callers |
| Unexpected database writes | `?previewwrite=1` previews mutable SQL in dev mode; other side effects can still occur |
| Configuration or task discovery | `/dev/config`, `/dev/config/audit`, `/dev/tasks` |

For stale local caches use `?flush` when needed. For schema or configuration changes follow
the local build instructions in `AGENTS.md`. Check the original request again without debug flags.

## PHPUnit database permissions

Only for the local DDEV test database error `Access denied for user 'db'@'%' to database 'ss_tmpdb_*'`,
review `.ddev/mysql/grant_test_privileges.sql` and confirm permission to change grants before running:

```bash
mysql -h db -u root -proot < .ddev/mysql/grant_test_privileges.sql
```

Rerun the failing test and report the result.
