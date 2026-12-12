# Wander task handoffs

Check the owner's current assignments and open pull requests too. This file only reflects work recorded in this checkout. Share new assignments with both sessions before parallel editing. When a task finishes, remove its row after the handoff.

| Task | Editor | Branch or PR | Files and sections | Status and next step |
| --- | --- | --- | --- | --- |
| What was here before? as one button with one combined prompt (the owner's request) | Claude | [#10](https://github.com/okitasan-dev/Wander/pull/10), `claude/one-history-button` | index.html: `histPrompt`, `chooseDepth`'s history row, `spotPast`/`spotWire`; tests features-336, whats-here, drop-pin | Implemented and tested (provisionally 3.67.0). Next: Codex reviews #10, then the owner's approval. |
| Delete old `claude/…` branches on GitHub (all already in main or abandoned, incl. an unmerged Nov 2026 tour-guide server that doesn't fit the no-server design) | Codex or the owner | none | GitHub branches only, no files | Owner approved deleting them (Dec 11). Claude's environment refuses branch deletion. Keep `main` and any branch with an open pull request; merged `claude/collab-notes` and `claude/depth-menu` can go too. |

For a handoff, include the commit, tests run, remaining concerns and who will handle the next edit or release. Keep longer-term ideas in the Open threads and ideas section of CLAUDE.md.
