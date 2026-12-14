<?php

namespace Deployer;

use Exception;

// Tasks
desc('Populate .env file');
task('silverstripe:create_dotenv', function (): void {
    $stage = get('labels')['stage'];
    run("cd {{deploy_path}} && if [ ! -d shared ]; then mkdir shared; fi");
    $envPath = "{{deploy_path}}/shared/.env";
    $hasEnvFile = run("if [ -e {{deploy_path}}/shared/.env ]; then echo 'true'; fi");
    if ($hasEnvFile) {
        return;
    }

    $errorEmail = ask('Please enter error E-Mail', '');
    $adminEmail = ask('Please enter admin E-Mail', '');
    $dbServer = ask('Please enter the database server', '127.0.0.1');
    $dbUser = ask('Please enter the database username', DEP_SERVER_USER . '_' . $stage);
    $dbName = ask('Please enter the database name', DEP_SERVER_USER . '_' . substr($stage, 0, 8));
    $dbPass = str_replace("'", "\\'", askHiddenResponse('Please enter the database password'));
    $type = in_array($stage, ['test', 'stage', 'staging']) ? 'test' : 'live';
    $cmsDefaultUser = ask('Please enter a CMS default username', 'admin');
    $cmsDefaultPass = str_replace("'", "\\'", askHiddenResponse('Please enter the CMS password'));
    $baseUrl = get('url') ? "SS_BASE_URL='" . rtrim(get('url'), '/') . "'" : "# SS_BASE_URL=''";
    $urlHost = parse_url((string) get('url'), PHP_URL_HOST);
    $allowedHosts = $urlHost && preg_match('/^[A-Za-z0-9.-]+$/', $urlHost) ? $urlHost : '*';

    $contents = <<<ENV
# Environment dev/test/live
SS_ENVIRONMENT_TYPE='{$type}'
{$baseUrl}
SS_ALLOWED_HOSTS='{$allowedHosts}'

SS_DEFAULT_ADMIN_USERNAME='{$cmsDefaultUser}'
SS_DEFAULT_ADMIN_PASSWORD='{$cmsDefaultPass}'

SS_ERROR_EMAIL='{$errorEmail}'
SS_ADMIN_EMAIL='{$adminEmail}'
# MAILER_DSN=''
# SS_SEND_ALL_EMAILS_FROM=''

## Database
SS_DATABASE_CLASS='MySQLDatabase'
SS_DATABASE_USERNAME='{$dbUser}'
SS_DATABASE_PASSWORD='{$dbPass}'
SS_DATABASE_SERVER='{$dbServer}'
SS_DATABASE_NAME='{$dbName}'

SS_ERROR_LOG='silverstripe.log'

GHOSTSCRIPT_PATH='/usr/bin/gs'

# Maps key from:
# https://console.cloud.google.com/apis/library
# APP_GOOGLE_MAPS_KEY=''
# reCAPTCHA key from: https://www.google.com/recaptcha/admin/create
# SS_NOCAPTCHA_SITE_KEY=''
# SS_NOCAPTCHA_SECRET_KEY=''

SCRIPT_FILENAME=''

ENV;

    // heredoc is a mess with this setup
    // most probable .editorconfig adds some carriage return after EOL, which make it fail!
    // $command = <<<BASH
    // cat >{$envPath} <<EOL
    // $contents
    // EOL
    // BASH;

    run('echo "'. $contents .'" &> '. $envPath);

});


desc('Sets SCRIPT_FILENAME to the current path in .env file');
task('silverstripe:set_script_filename', function (): void {
    $hasEnvFile = run("if [ -e {{deploy_path}}/shared/.env ]; then echo 'true'; fi");
    if (!$hasEnvFile) {
        return;
    }
    $deploy_path = get('deploy_path');
    $path = run("realpath {{release_or_current_path}}");
    run("sed -i.bak -e \"/SCRIPT_FILENAME/ s|=.*|='\\" . $path . "'|\" $deploy_path/shared/.env && rm -f $deploy_path/shared/.env.bak");
});


desc('Sets SS_BASE_URL and SS_ALLOWED_HOSTS in .env to the stage URL (DEP_LIVE_URL / DEP_TEST_URL)');
task('silverstripe:set_base_url', function (): void {
    $url = get('url');
    if (!$url) {
        writeln('No url configured for this stage, SS_BASE_URL left untouched.');

        return;
    }

    $env = '{{deploy_path}}/shared/.env';
    $line = "SS_BASE_URL='" . rtrim($url, '/') . "'";
    // CLI has no request host, without SS_BASE_URL sake renders absolute URLs with the server hostname
    run(
        "if grep -q '^SS_BASE_URL=' {$env}; then sed -i.bak \"s|^SS_BASE_URL=.*|{$line}|\" {$env} && rm -f {$env}.bak; "
        . "elif grep -q '^# *SS_BASE_URL=' {$env}; then sed -i.bak \"s|^# *SS_BASE_URL=.*|{$line}|\" {$env} && rm -f {$env}.bak; "
        . "else echo \"{$line}\" >> {$env}; fi",
    );

    // only replaces the wildcard, a hand-maintained host list stays untouched
    $host = parse_url($url, PHP_URL_HOST);
    if ($host && preg_match('/^[A-Za-z0-9.-]+$/', $host)) {
        run("sed -i.bak \"s|^SS_ALLOWED_HOSTS='\\*'|SS_ALLOWED_HOSTS='{$host}'|\" {$env} && rm -f {$env}.bak");
    }
});


desc('install composer in ~/bin');
task('silverstripe:installtools', function (): void {
    $hasComposer = run("if [ -e ~/bin/composer.phar ]; then echo 'true'; fi");
    if ('true' != $hasComposer) {
        // run('curl https://getcomposer.org/composer-1.phar --create-dirs -o ~/bin/composer.phar');
        run('curl https://getcomposer.org/composer-stable.phar --create-dirs -o ~/bin/composer.phar');
        run('chmod +x ~/bin/composer.phar');
    }
});


set('restic_version', '0.19.0');
desc('Install restic binary in ~/bin (x86_64 Linux)');
task('silverstripe:installrestic', function (): void {
    $version = get('restic_version');
    $bin = '~/bin/restic';

    $installedVersion = run("if [ -x {$bin} ]; then {$bin} version 2>/dev/null || true; fi");
    if (str_contains($installedVersion, $version)) {
        writeln("restic {$version} already installed.");

        return;
    }

    // Static Go binary
    // Check https://github.com/restic/restic/releases for updated version on bump.
    $url = "https://github.com/restic/restic/releases/download/v{$version}/restic_{$version}_linux_amd64.bz2";
    run('mkdir -p ~/bin');
    run("curl -fsSL {$url} | bunzip2 > {$bin}");
    run("chmod +x {$bin}");
    writeln('Installed: ' . run("{$bin} version"));
});


desc('Deploy backup script');
task('silverstripe:deploy_backup_script', function (): void {
    upload('deploy/backup.sh', '{{deploy_path}}/backup.sh');
    run('chmod +x {{deploy_path}}/backup.sh');
    writeln('Deployed: {{deploy_path}}/backup.sh');
});


desc('Run composer vendor-expose');
task('silverstripe:vendor_expose', function (): void {
    run('cd {{release_or_current_path}} && {{bin/composer}} vendor-expose');
});


// Reset php/lsphp/php-fpm process on server realpath/symlink-caching
// https://deployer.org/docs/7.x/avoid-php-fpm-reloading
// silverstripe:set_script_filename *should* fix above, but...
desc('Run pkill to reset php process');
task('pkill', function (): void {
    try {
        run('pkill -f {{php_process}}');
    } catch (Exception $exception) {
        writeln($exception->getMessage());
    }
});


desc('Run dev/build');
task('silverstripe:dev_build', function (): void {
    run('cd {{release_or_current_path}} && {{bin/php}} ./vendor/bin/sake db:build --flush');
});


desc('Regenerate static error pages if missing or referencing outdated hashed assets');
task('silverstripe:regenerate_error_pages', function (): void {
    // vendor/bin/sake is a shell proxy on the server, so it must be executed, not passed to php
    run('cd {{release_or_current_path}} && {{bin/php}} ./vendor/bin/sake tasks:regenerate-error-documents');
});


task('silverstripe:htaccessperstage', function (): void {
    $stage = get('labels')['stage'];
    // upload htaccess, if a specific version for the current stage exist
    if (file_exists('deploy/' . $stage . '.htaccess')) {
        writeln('Overwriting .htaccess with deploy/' . $stage . '.htaccess');
        upload('deploy/' . $stage . '.htaccess', "{{release_or_current_path}}/public/.htaccess", [
            'options' => [
                "--perms",
                "--delete",
                // "--chmod=605"
            ],
        ]);
    }

    // canonical host = host of the stage url (DEP_LIVE_URL / DEP_TEST_URL), skipped if no url is set
    $host = parse_url((string) get('url'), PHP_URL_HOST);
    if ($host && preg_match('/^[A-Za-z0-9.-]+$/', $host)) {
        writeln('Setting CANONICAL_HOST to ' . $host);
        $htaccess = '{{release_or_current_path}}/public/.htaccess';
        run(sprintf(
            "sed -i.bak -E 's|^[[:space:]]*#?[[:space:]]*(RewriteRule \\^ - \\[E=CANONICAL_HOST:)[^]]*\\]|    \\1%s]|' %s && rm -f %s.bak",
            $host,
            $htaccess,
            $htaccess,
        ));
    }
})->desc('upload/replace .htaccess stage specific & set CANONICAL_HOST from stage url');


desc('Create directory for dumps');
task('silverstripe:create_dump_dir', function (): void {
    run("cd {{deploy_path}} && if [ ! -d dumps ]; then mkdir dumps; fi");
});


desc('Upload assets');
task('silverstripe:upload_assets', function (): void {
    $stage = get('labels')['stage'];
    if (!askConfirmation("Are you sure you want to overwrite the {$stage} assets?")) {
        echo "🐔\n";
        exit;
    }
    upload('public/assets/', '{{deploy_path}}/shared/public/assets', [
        'options' => [
            "--exclude={'error-*.html','_tinymce','.htaccess','.DS_Store','._*'}",
            "--delete",
        ],
    ]);
});
// after('silverstripe:upload_assets', 'deploy:writable');
after('silverstripe:upload_assets', 'silverstripe:regenerate_error_pages');


desc('Download assets');
task('silverstripe:download_assets', function (): void {
    download('{{deploy_path}}/shared/public/assets/', 'public/assets', [
        'options' => [
            "--exclude={'error-*.html','_tinymce','.htaccess','.DS_Store','._*'}",
            // "--omit-dir-times",
            "--delete",
            "--bwlimit=4096", // for whatever reason, this is needed on some boxes to successfully download
        ],
    ]);
});


desc('Upload database');
task('silverstripe:upload_database', function (): void {
    $stage = get('labels')['stage'];
    if (!askConfirmation("Are you sure you want to overwrite the {$stage} database?")) {
        echo "🐔\n";
        exit;
    }

    invoke('silverstripe:create_dump_dir');

    if (!test('[ -f {{deploy_path}}/shared/.env ]')) {
        writeln("<error>Unable to find .env file on remote server.</error>");
        exit;
    }

    $filename = 'db-' . date('Y-m-d-H-i-s') . '.gz';
    $localPath = sys_get_temp_dir() . '/' . $filename;

    // Export database
    runLocally(getExportDatabaseCommand('.env', $localPath));

    // Upload database
    upload($localPath, "{{deploy_path}}/dumps/");

    // Import database
    run(getImportDatabaseCommand('{{deploy_path}}/shared/.env', "{{deploy_path}}/dumps/{$filename}"));

    // Tidy up
    runLocally("rm {$localPath}");
    run("rm {{deploy_path}}/dumps/{$filename}");
});


desc('Download database');
task('silverstripe:download_database', function (): void {
    invoke('silverstripe:create_dump_dir');

    if (!test('[ -f {{deploy_path}}/shared/.env ]')) {
        writeln("<error>Unable to find .env file on remote server.</error>");
        exit;
    }

    $filename = 'db-' . date('Y-m-d-H-i-s') . '.gz';
    $localPath = sys_get_temp_dir() . '/' . $filename;

    // Export database
    run(getExportDatabaseCommand('{{deploy_path}}/shared/.env', "{{deploy_path}}/dumps/{$filename}"));

    // Download database
    download("{{deploy_path}}/dumps/{$filename}", $localPath);

    // Import database
    runLocally(getImportDatabaseCommand('.env', $localPath));

    // Tidy up
    runLocally("rm {$localPath}");
    run("rm {{deploy_path}}/dumps/{$filename}");
});

set('mysql_default_charset', 'utf8mb4');
set(
    'mysqldump_args',
    implode(' ', [
        '--no-tablespaces',
        '--skip-opt',
        '--add-drop-table',
        '--extended-insert',
        '--create-options',
        '--quick',
        '--set-charset',
        '--default-character-set={{mysql_default_charset}}',
    ]),
);

set(
    'mysql_args',
    implode(' ', [
        '--default-character-set={{mysql_default_charset}}',
    ]),
);


function getExportDatabaseCommand($envPath, $destination)
{
    $usernameArg = '--user=$SS_DATABASE_USERNAME';
    $passwordArg = '--password=$SS_DATABASE_PASSWORD';
    $hostArg = '--host=$SS_DATABASE_SERVER';
    $databaseArg = '$SS_DATABASE_PREFIX$SS_DATABASE_NAME';

    // Source env file only if it exists; fall back to already-exported vars (e.g. DDEV web_environment)
    $loadEnvCmd = "[ -f {$envPath} ] && { set -a && . {$envPath} && set +a; } || true";

    $exportDbCmd = "mysqldump {{mysqldump_args}} {$usernameArg} {$passwordArg} {$hostArg} {$databaseArg} | gzip > {$destination}";

    return "{$loadEnvCmd} && {$exportDbCmd}";
}


function getImportDatabaseCommand($envPath, $source)
{
    $usernameArg = '--user=$SS_DATABASE_USERNAME';
    $passwordArg = '--password=$SS_DATABASE_PASSWORD';
    $hostArg = '--host=$SS_DATABASE_SERVER';
    $databaseArg = '$SS_DATABASE_PREFIX$SS_DATABASE_NAME';

    // Source env file only if it exists; fall back to already-exported vars (e.g. DDEV web_environment)
    $loadEnvCmd = "[ -f {$envPath} ] && { set -a && . {$envPath} && set +a; } || true";

    $createDbArg = "--execute='create database if not exists `'{$databaseArg}'`;'";
    $createDbCmd = "mysql {{mysql_args}} {$usernameArg} {$passwordArg} {$hostArg} {$createDbArg}";

    // https://gorannikolovski.com/blog/mariadb-import-issue-error-at-line-1-unknown-command
    // $importDbCmd = "gunzip < {$source} | mysql {{mysql_args}} {$usernameArg} {$passwordArg} {$hostArg} {$databaseArg}";
    $importDbCmd = "gunzip < {$source} | mysql {{mysql_args}} {$usernameArg} {$passwordArg} {$hostArg} {$databaseArg} --force";

    return "{$loadEnvCmd} && {$createDbCmd} && {$importDbCmd}";
}


desc('Creates a DB-dump in dumps-dir and delete older dumps with "auto" as prefix to to two times the number specified in keep_releases.');
task('silverstripe:remote_dump', function ($prefix = 'auto'): void {
    $stage = get('labels')['stage'];

    invoke('silverstripe:create_dump_dir');

    $releaseNo = basename(run('realpath {{release_or_current_path}}'));
    if ($releaseNo) {

        $filename = get('application') . '-' . $stage . '-' . $releaseNo . '-db-' . date('Y-m-d-H-i-s') . '.sql.gz';
        $filename = $prefix . '-' . $filename;

        // delete older dumps
        run('rm -f $(ls -1t {{deploy_path}}/dumps/auto-' . get('application') . '-' . $stage . '* | tail -n +' . (get('keep_releases') * 2) . ')');

        // Dump database remote DB
        run(getExportDatabaseCommand('{{deploy_path}}/shared/.env', "{{deploy_path}}/dumps/{$filename}"));

        $dumpsdirsize = run('du -h {{deploy_path}}/dumps');
        writeln('dumps directory size: ' . $dumpsdirsize);
    }
});


desc('Expose deployed commit hash at public/{DEP_HASHHASH}');
task('silverstripe:expose_revision', function (): void {
    if (!defined('DEP_HASHHASH') || trim((string) DEP_HASHHASH) === '') {
        return;
    }

    $hash = trim((string) DEP_HASHHASH);
    if (!preg_match('/^[a-f0-9]{16,64}$/i', $hash)) {
        writeln('<error>Invalid DEP_HASHHASH format (expected 16-64 hex chars).</error>');

        return;
    }

    if (!test('[ -f {{release_or_current_path}}/REVISION ]')) {
        writeln('<comment>No REVISION file found, skipping expose_revision.</comment>');

        return;
    }

    $webroot = test('[ -d {{release_or_current_path}}/public ]')
        ? '{{release_or_current_path}}/public'
        : '{{release_or_current_path}}';

    run("cp {{release_or_current_path}}/REVISION {$webroot}/{$hash}");
});
