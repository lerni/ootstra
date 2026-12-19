# Task: Guard agent commands before execution

Status: done

## Context & Goal
Enforce the shared project rules in Claude Code, VS Code Copilot and OpenCode.
Deny Deployer, remote SSH/transfers and PopulateTask. Ask before Git writes and every
`gh` invocation. Keep ordinary inspection subject to the client's existing permissions.

## System Constraints
- Follow `AGENTS.md` and `.prompts/system/silverstripe-conventions.md`.
- Use a shared local policy. Never execute protected commands during verification.
- Test command classification, client responses and handling of invalid input. Document limits.

## Execution Log
- Agent: OpenCode. Reviewed client hook contracts and local task definitions.
- Added the shared Python guard, Claude and Copilot hook configurations and OpenCode v2
  permission plugin. Aligned the agent and Elemental instructions on PopulateTask.
- Python and Node checks passed using inert command strings. OpenCode reported the plugin
  active in this workspace. Interactive client approval dialogs remain unverified.
- Agent: GitHub Copilot. Guarded `.claude/settings.json` with `${CLAUDE_PROJECT_DIR:-.}`
  and a `CLAUDE_PROJECT_DIR` check in `guard.py` so Copilot's cross-tool `.claude/settings.json`
  loader does not fail-close or double-run alongside `.github/hooks/guard-commands.json`.
