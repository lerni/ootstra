---
name: prompt-spec
description: 'Use for non-trivial project work and /prompt-spec requests: create, refine, promote or complete a task spec in .prompts/tasks/, number NNNN-slug.md files, handle ignored _ drafts, update NEXT.md and prepare Prompt-Spec: commit trailers.'
---

# Maintain a prompt spec

Paths below are relative to the repository root. Follow `AGENTS.md` and
`.prompts/system/silverstripe-conventions.md`. Routine questions, reviews and trivial
fixes need no spec unless requested. A request to write a spec alone does not authorise
implementation, staging or committing.

## 1. Find or create the spec

- Check `git status --short`, the current task, `.prompts/tasks/` and `NEXT.md`.
  Search filenames and content, including ignored drafts. Reuse the matching spec for
  follow-ups; preserve its number and history. Never edit `app/todo`.
- For a new task, list the directory directly (`ls -1 .prompts/tasks/`). Include tracked,
  untracked and ignored files matching `^_?([0-9]{4})-.+\.md$`. Take the highest numeric
  prefix plus one, starting at `0001`. Use four digits and a short lowercase kebab-case slug.
  Check for collisions before writing. Never renumber unrelated specs.
- Start from `.prompts/templates/feature-spec.md`. Use `.prompts/tasks/NNNN-slug.md`
  for versioned work or `.prompts/tasks/_NNNN-slug.md` for ignored drafts and local-only
  specs. Keep local-only work private until the user requests promotion.
- Fill in the title, `Status: active`, context, goal, constraints and execution log.
  Include testable completion criteria. Omit credentials, personal data and placeholder SHAs.

## 2. Refine and promote

- Refine the same file as scope changes. Record decisions, verification and outstanding
  work concisely. Keep `Status: active` while implementation or verification is pending.
- Keep the corresponding `NEXT.md` entry while the spec is ignored. On promotion, recheck
  the number against other specs and drafts. If taken, allocate the next free number.
  Remove the leading `_` and verify the destination is not ignored with `git check-ignore -v <path>`.
- Remove only the matching backlog item in the same change that introduces the versioned
  spec, including when creating it directly. Preserve unrelated backlog edits.

## 3. Finish and reference

- After implementation and verification, set `Status: done`. Retain the spec. Report
  the final path, status and any remaining limitations.
- For a commit covering versioned work, put the exact repo-relative path in a trailer
  after a blank line. Never reference an ignored draft. Example:

```text
feat(blocks): add hero block

Prompt-Spec: .prompts/tasks/0042-add-custom-silverstripe-block.md
```

- Propose the message when appropriate. Git writes still require explicit user permission.
  Only record commit IDs that already exist. Never amend a commit just to insert its own ID.
