"""Use inert command strings only. Run from the repo root with unittest discovery."""

import json
import os
from pathlib import Path
import subprocess
import unittest

from guard import classify, decide


ROOT = Path(__file__).resolve().parents[2]


class GuardTests(unittest.TestCase):
    def check_commands(self, expected, commands):
        for command in commands:
            with self.subTest(command=command):
                self.assertEqual(classify(command)[0], expected)

    def test_defer_to_client(self):
        self.check_commands('pass', [
            'git status --short', 'git diff --cached -- deploy.php', 'git log -3',
            'git -C ./app --no-pager show HEAD:deploy.php', 'git check-ignore -v file',
            'git grep "git push"', 'rg "ssh|dep|PopulateTask" README.md',
            'cat deploy.php', 'echo "git commit && ssh host"', 'rsync -a a/ b/',
            'php ./vendor/bin/sake db:build --flush', 'ddev sake config:dump',
            'php ./vendor/bin/ssshell -n --no-pager --no-color', 'npm run build',
            'curl -fsS "$DDEV_PRIMARY_URL/?execmetric=1"', 'php -l app/src/Page.php',
            'php -l deploy.php', 'command -v gh', 'git branch --show-current',
        ])

    def test_approval(self):
        self.check_commands('ask', [
            'git ' + command for command in ('commit', 'add .', 'push', 'tag v1', 'stash',
            'reset', 'restore .', 'clean', 'checkout', 'switch', 'merge', 'rebase',
            'cherry-pick', 'revert', 'update-ref', 'unknown-alias', 'diff --output=file')
        ] + [
            'gh', 'gh --version', 'gh pr list', '/usr/bin/gh issue view 1',
            'A=1 /usr/bin/git -C "my repo" push', 'env X=1 gh auth status',
            'git status && git commit -m "hello world"', 'ls\ngit add .',
            'bash -lc "gh repo view"', 'command git push', 'ddev exec git commit',
            'echo "$(gh pr list)"', 'git status | cat; gh api user',
            'ddev exec git push', 'env bash -c "gh"',
        ])

    def test_denials(self):
        self.check_commands('deny', [
            'dep', 'vendor/bin/dep releases', 'php ./vendor/bin/dep deploy test',
            'php -f /work/deploy.php', 'ddev exec php ./vendor/bin/dep ssh live',
            'env A=b /usr/bin/ssh host', 'scp x host:/tmp', 'sftp host',
            'rsync -az ./assets/ host:/assets/', 'rsync host:foo .', 'ddev pull',
            'gh issue list && ssh live', 'git commit; bash -lc "dep deploy"',
            'php ./vendor/bin/sake tasks:PopulateTask', 'sake task:PopulateTask',
            'ddev sake dev/tasks/PopulateTask', 'task:PopulateTask',
            'curl "$DDEV_PRIMARY_URL/dev/tasks/PopulateTask"', 'git commit "',
            'sudo sh -c "php vendor/bin/sake tasks:PopulateTask"',
            'php8.5 ./vendor/bin/sake tasks:PopulateTask', 'bash -c "ssh"',
        ])

    def test_other_tools(self):
        for label in ('deploy live', 'ssh test', 'shell: dep releases live',
                      'download database from live', 'deploy:unlock test', 'PopulateTask'):
            with self.subTest(label=label):
                self.assertEqual(decide('run_task', {'taskId': label})[0], 'deny')
        self.assertEqual(decide('runTask', {'name': 'custom task'})[0], 'ask')
        self.assertEqual(decide('mcp__server__populate_task', {})[0], 'deny')
        self.assertEqual(decide('Read', {'file_path': 'deploy.php'})[0], 'pass')
        self.assertEqual(decide('WebFetch', {'url': '/dev/tasks/PopulateTask'})[0], 'deny')

    def hook(self, client, payload, claude_dir=str(ROOT)):
        if client == 'claude':
            config = json.loads((ROOT / '.claude/settings.json').read_text())
            invocation = config['hooks']['PreToolUse'][0]['hooks'][0]['command']
        else:
            config = json.loads((ROOT / '.github/hooks/guard-commands.json').read_text())
            invocation = config['hooks']['preToolUse'][0]['command']
        env = {k: v for k, v in os.environ.items() if k != 'CLAUDE_PROJECT_DIR'}
        if claude_dir is not None:
            env['CLAUDE_PROJECT_DIR'] = claude_dir
        # Only the fixed hook entry point runs; test payloads travel through stdin.
        result = subprocess.run(['sh', '-c', invocation], cwd=ROOT, text=True, check=True,
                                input=json.dumps(payload), capture_output=True, env=env)
        return json.loads(result.stdout)

    def test_claude(self):
        self.assertEqual(self.hook('claude', {'tool_name': 'Bash', 'tool_input': {'command': 'dep'}},
                                   claude_dir=None), {})
        self.assertEqual(self.hook('claude', {})['hookSpecificOutput']['permissionDecision'], 'deny')
        for command, expected in [('gh --help', 'ask'), ('dep', 'deny')]:
            output = self.hook('claude', {'tool_name': 'Bash', 'tool_input': {'command': command}})
            self.assertEqual(output['hookSpecificOutput']['hookEventName'], 'PreToolUse')
            self.assertEqual(output['hookSpecificOutput']['permissionDecision'], expected)
        self.assertEqual(self.hook('claude', {'tool_name': 'Bash', 'tool_input': {'command': 'git log'}}), {})

    def test_copilot(self):
        for args, expected in [({'command': 'gh repo view'}, 'ask'),
                               ('{"command":"ssh host"}', 'deny'), ('bad json', 'deny')]:
            output = self.hook('copilot', {'toolName': 'bash', 'toolArgs': args})
            self.assertEqual(output['permissionDecision'], expected)
        self.assertEqual(self.hook('copilot', {'toolName': 'run_in_terminal', 'toolArgs': {'command': 'git diff'}}), {})
