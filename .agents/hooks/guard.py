"""Classify agent tool input. Never execute or log the supplied command."""

import json
import os
import re
import shlex
import sys
from urllib.parse import unquote


PASS = ('pass', '')  # Leave the client's permission checks in place.
GIT = ('ask', 'Git writes and unrecognised Git operations require explicit approval.')
GH = ('ask', 'Every GitHub CLI invocation requires approval, including reads.')
REVIEW = ('ask', 'Review this wrapper or task before execution.')
REMOTE = ('deny', 'Deployment, SSH and remote file transfers are prohibited.')
POPULATE = ('deny', 'PopulateTask is prohibited: it can truncate project data.')
INVALID = ('deny', 'The command guard could not read this tool input.')
PRIORITY = {'pass': 0, 'ask': 1, 'deny': 2}

GIT_READ = {
    'status', 'diff', 'diff-files', 'diff-index', 'diff-tree', 'log', 'show',
    'ls-files', 'ls-tree', 'grep', 'blame', 'check-ignore', 'check-attr',
    'rev-parse', 'rev-list', 'describe', 'cat-file', 'merge-base', 'shortlog',
    'for-each-ref', 'name-rev', 'show-ref', 'version', 'help',
}
DEPLOY = {'dep', 'dep.phar', 'deployer', 'deployer.phar', 'deploy', 'deploy.php', 'deploy.sh'}
REMOTE_TOOLS = {'ssh', 'scp', 'sftp', 'ssh-copy-id', 'sshpass'}
SHELLS = {'sh', 'bash', 'zsh', 'dash', 'ksh', 'pwsh', 'powershell', 'eval'}
WRAPPERS = {'env', 'sudo', 'command', 'exec', 'time', 'nohup', 'nice', 'timeout', 'xargs',
            'ddev', 'composer', 'npm', 'npx', 'pnpm', 'yarn', 'docker', 'podman'}
NESTED = DEPLOY | REMOTE_TOOLS | SHELLS | {'git', 'gh', 'rsync', 'sake', 'curl', 'wget', 'http'}
PHP = re.compile(r'php[\d.]*')
POPULATE_NAME = re.compile(r'populate[_-]?task', re.I)
SHELL_TOOLS = {'bash', 'shell', 'powershell', 'pwsh', 'monitor', 'run_in_terminal',
               'runinterminal', 'terminal', 'execute_command', 'run_command'}
TASK_TOOLS = {'run_task', 'run_tasks', 'runtask', 'run_vscode_task', 'runvscodetask', 'execute_task'}
TASK_NAME = re.compile(r'^(?:dep|deploy|ssh|download (?:assets|database) from)(?:[:\s]|$)', re.I)
ASSIGNMENT = re.compile(r'^[A-Za-z_]\w*=')
SEPARATOR = re.compile(r'[;&|()\n]+')


def strongest(decisions):
    return max(decisions, key=lambda d: PRIORITY[d[0]], default=PASS)


def executable(token):
    return token.rsplit('/', 1)[-1].lower().removesuffix('.exe')


def git_decision(args):
    while args:
        flag, *args = args
        if flag in ('-C', '--git-dir', '--work-tree', '--namespace'):
            args = args[1:]
        elif flag in ('--no-pager', '-P', '--no-optional-locks', '--bare', '--literal-pathspecs'):
            continue
        elif flag.startswith(('--git-dir=', '--work-tree=', '--namespace=', '-C')):
            continue
        elif flag == 'branch' and args in ([], ['--show-current']):
            return PASS
        elif flag in GIT_READ or flag in ('--version', '--help'):
            return GIT if any(a.split('=')[0] in ('--output', '--ext-diff', '--exec') for a in args) else PASS
        else:
            # Includes aliases, -c overrides and subcommands with both read and write modes.
            return GIT
    return PASS


def simple(words, depth):
    while words and (ASSIGNMENT.match(words[0]) or words[0] in ('!', 'if', 'then', 'else', 'elif', 'do', 'while', 'until', '{')):
        words = words[1:]
    if not words:
        return PASS
    cmd, args = executable(words[0]), words[1:]
    if POPULATE_NAME.search(cmd):
        return POPULATE
    if cmd in DEPLOY | REMOTE_TOOLS:
        return REMOTE
    if cmd == 'gh':
        return GH
    if cmd == 'git':
        return git_decision(args)
    if cmd == 'rsync' and any(re.match(r'^(?:rsync://|[^/\s]+:)', a) for a in args):
        return REMOTE
    if cmd in SHELLS:
        for i, arg in enumerate(args):
            if arg.lower() in ('-command', '--command') or re.fullmatch(r'-[a-z]*c[a-z]*', arg):
                return classify(args[i + 1], depth + 1) if i + 1 < len(args) else INVALID
        if cmd == 'eval':
            return classify(' '.join(args), depth + 1)
        if any(executable(a) in DEPLOY for a in args):
            return REMOTE
    if cmd in WRAPPERS:
        if cmd == 'command' and args[:1] in (['-v'], ['-V']):
            return PASS
        if cmd == 'ddev' and args[:1] in (['pull'], ['push']):
            return REMOTE
        # Wrappers have different flags; check nested executable names and quoted commands.
        decisions = []
        for i, arg in enumerate(args):
            if executable(arg) in NESTED or PHP.fullmatch(executable(arg)):
                decisions.append(simple(args[i:], depth + 1))
                break
            if any(c.isspace() for c in arg) and not ASSIGNMENT.match(arg):
                decisions.append(classify(arg, depth + 1))
        return strongest(decisions)
    if PHP.fullmatch(cmd) and args[:1] in (['-l'], ['--syntax-check']):
        return PASS
    if PHP.fullmatch(cmd) and any(executable(a) in DEPLOY for a in args):
        return REMOTE
    if cmd in ('sake', 'curl', 'wget', 'http') or PHP.fullmatch(cmd):
        if POPULATE_NAME.search(unquote(' '.join(words))):
            return POPULATE
    if cmd.startswith(('$', '`')):
        return REVIEW
    return PASS


def classify(command, depth=0):
    if not isinstance(command, str) or not command.strip() or depth > 8:
        return INVALID
    lexer = shlex.shlex(command.replace('\\\n', ''), posix=True, punctuation_chars=';&|()\n')
    lexer.whitespace = ' \t\r'
    lexer.whitespace_split = True
    lexer.commenters = ''
    decisions, words = [], []
    try:
        for token in lexer:
            if SEPARATOR.fullmatch(token):
                decisions.append(simple(words, depth))
                words = []
            else:
                words.append(token)
        decisions.append(simple(words, depth))
    except ValueError:
        return INVALID
    # Also inspect substitutions inside double-quoted arguments.
    for match in re.finditer(r'\$\(([^()]*)\)|`([^`]+)`', command):
        decisions.append(classify(match[1] or match[2], depth + 1))
    return strongest(decisions)


def decide(tool, args):
    tool = tool.lower()
    if POPULATE_NAME.search(tool):
        return POPULATE
    if tool.endswith('__run_task'):
        tool = 'run_task'
    if tool not in SHELL_TOOLS | TASK_TOOLS | {'webfetch', 'fetch', 'fetch_webpage'}:
        return PASS
    if isinstance(args, str):
        args = json.loads(args)
    if not isinstance(args, dict):
        return INVALID
    if tool in SHELL_TOOLS:
        return classify(args.get('command'))
    if tool in TASK_TOOLS:
        keys = ('taskId', 'taskName', 'task_id', 'task_name', 'task', 'label', 'name', 'id')
        label = next((args[k] for k in keys if k in args), '')
        if not isinstance(label, str) or not label:
            return INVALID
        label = re.sub(r'^(?:shell|process):\s*', '', label.strip(), flags=re.I)
        if TASK_NAME.match(label):
            return REMOTE
        if POPULATE_NAME.search(label):
            return POPULATE
        return strongest([REVIEW, classify(label)])
    return POPULATE if POPULATE_NAME.search(unquote(str(args))) else PASS


def main(client):
    if client == 'claude' and not os.environ.get('CLAUDE_PROJECT_DIR'):
        # Copilot also loads .claude/settings.json without CLAUDE_PROJECT_DIR;
        # defer to .github/hooks/guard-commands.json so policy runs once.
        print('{}')
        return
    try:
        event = json.load(sys.stdin)
        if client == 'opencode':
            resources = event['resources']
            if not isinstance(resources, list) or not resources:
                raise ValueError()
            result = strongest(classify(c) for c in resources)
        elif 'toolName' in event:
            result = decide(event['toolName'], event.get('toolArgs'))
        else:
            result = decide(event['tool_name'], event.get('tool_input'))
    except (AttributeError, KeyError, ValueError, TypeError, RecursionError):
        result = INVALID

    decision, reason = result
    output = {}
    if decision != 'pass':
        output = {'permissionDecision': decision, 'permissionDecisionReason': reason}
        if client == 'claude':
            output = {'hookSpecificOutput': {'hookEventName': 'PreToolUse', **output}}
    print(json.dumps(output))


if __name__ == '__main__':
    main(sys.argv[1])
