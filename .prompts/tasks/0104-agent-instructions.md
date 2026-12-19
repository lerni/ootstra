# Task: Streamline shared agent instructions

Status: done

## Context & Goal
Apply the review of the staged AGENTS.md cleanup. Keep project decisions and safeguards
in the shared instructions, with detailed debugging and visual checks in reusable skills.

## System Constraints
- Preserve the user's staged work and follow `.prompts/system/silverstripe-conventions.md`.
- Keep CLI fallbacks consistent with local tooling. Do not change application behaviour.

## Execution Log
- Agent: OpenCode
- Updated AGENTS.md and the spec lifecycle. Added shared debugging and visual regression skills.
- Verified local read-only SSShell examples. Replaced conflicting heredoc imports with fully qualified names.
- Documented Phpactor stubs, extension typing, app YAML linting, package boundaries and read-only MCP lookups.
- Added a shared structured-data-schema skill covering PHP providers, graph linking and JSON-LD regression checks.
- Added the elemental-block skill for coordinated model, CMS, template, style, translation and fixture changes.
- Included public-safe picker previews and filename resolution for `purplespider/silverstripe-visual-block-picker`.
- Centralised the spec lifecycle in the shared prompt-spec skill and added the `/prompt-spec` command.
