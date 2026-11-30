# Rules for AI agents

These rules apply to every AI coding agent working in this repository (Claude Code, Codex, Cursor, Copilot and others).

## Git and GitHub

1. **Never push.** No `git push` in any form (including `--force`, `-C <dir> push`, aliases or scripts that push), and no writing to GitHub through an API, CLI or MCP tool: no pushing files, creating or updating files, deleting files or merging pull requests. Pushing is done only by a human.
2. **Commit only when asked.** An agent may create local commits only when the human explicitly asks for them in the current conversation. Never amend, rebase or rewrite commits the human did not ask about.
3. **Work through git.** All GitHub work goes through the local `git` repository. The agent prepares commits locally; the human reviews them (`git log`, `git diff`) and pushes them with `git push`.
4. **When a push is needed,** stop and tell the human which branch and commits are ready and the exact command to run (for example `git push origin main`).
5. Never commit secrets: `.env` files, keys, tokens or passwords. Only `.env.example` templates are tracked.
