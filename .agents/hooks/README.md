# Project command guard

`guard.py` inspects tool input on stdin. It neither executes nor logs the supplied commands.
It requires Python 3.9+ on the agent's execution host. Use an interactive session with
workspace hooks enabled, and approve individual operations only.

| Decision | Commands |
| --- | --- |
| Deny | Deployer and deployment scripts, SSH/SCP/SFTP, remote rsync, DDEV pull/push, PopulateTask, and the matching deployment task labels in `.vscode/tasks.json` |
| Ask | Every `gh` command, Git writes, unfamiliar Git subcommands or aliases, and other editor task launches |
| Defer to client | Recognised Git inspection commands and ordinary local development commands |

The strictest decision wins across a compound command. An empty response leaves existing
permissions intact. Approval applies to the whole submitted command. Do not combine separate
operations that require approval. Never run PopulateTask, even on disposable data.

## Integration

- **Claude Code:** `.claude/settings.json` uses `PreToolUse` and `hookSpecificOutput`.
  `${CLAUDE_PROJECT_DIR:-.}` and the `CLAUDE_PROJECT_DIR` check let Copilot load the file
  without failing or duplicating `.github/hooks/guard-commands.json`.
- **VS Code Copilot:** `.github/hooks/guard-commands.json` uses the Copilot `preToolUse`
  event (`toolName`, `toolArgs`) and top-level decisions. Run in a trusted workspace with
  hooks enabled. The deprecated Local harness has a different hook contract.
- **OpenCode v2:** `opencode.json` loads `./.agents/hooks/opencode`. The permission
  `evaluate` hook checks the shell resources extracted by OpenCode and preserves existing
  denials. It denies shell requests if the Python helper fails. Verify `project-command-guard`
  is active in the project plugin list.

These are agent guardrails for common command forms in this Linux workspace. They do not
enforce policy in manual terminals, inside arbitrary programs or scripts, or across every
MCP or browser action. Shell tokenisation is approximate. Ambiguous inputs can cause extra
prompts or missed matches. Client trust, hook timeouts, unattended approval modes and plugin
loading affect enforcement. Keep remote credentials isolated and use repository protections.

## Local tests

From the project root, use the following tests. Protected commands are inert strings.
The Python tests invoke both configured hook scripts with simulated client input. The
Node test registers the real plugin against a test permission context.

```sh
python3 -B -m unittest discover -s .agents/hooks -v
node .agents/hooks/test-opencode.mjs
```
