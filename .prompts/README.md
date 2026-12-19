# Prompt Specs

Versioned, refined prompts/specs that drive agent-assisted changes in this
repo. The spec is the artifact of record for *why* a change was made; git
commits are checkpoints of it.

## Layout
- `tasks/` — numbered specs for features and bug fixes.
- `system/` — standing conventions/constraints agents should follow across
  tasks (kept separate from `AGENTS.md` only when too task-specific to belong
  there).
- `templates/` — starting point for new task specs.

## Workflow

Run `/prompt-spec draft a hero block` or follow the [prompt-spec checklist](../.agents/skills/prompt-spec/SKILL.md)
with the [feature template](templates/feature-spec.md).

`deploy.php` excludes `.prompts/` and `NEXT.md` from test and live releases via `clear_paths`.
