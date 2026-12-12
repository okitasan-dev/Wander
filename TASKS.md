# Wander task handoffs

Check the owner's current assignments and open pull requests too. This file only reflects work recorded in this checkout. Share new assignments with both sessions before parallel editing. When a task finishes, remove its row after the handoff.

| Task | Editor | Branch or PR | Files and sections | Status and next step |
| --- | --- | --- | --- | --- |
| Phase 3 — What was here before? (brief: PHASE3.md in PR #7) | Claude, then Codex for review fixes | [#8](https://github.com/okitasan-dev/Wander/pull/8), `claude/what-was-here` | index.html: `chooseDepth`/`depthClose`, `dropPin`, `spotWire`, `hereOpen`, a new history prompt builder; tests features-336, whats-here, drop-pin | Implemented and tested (provisionally 3.66.0). Codex addressed the three review findings. Next: owner approval before publication, live ChatGPT and iPhone trials by the owner. Remove this row (and #7's) once merged. |
| Delete old `claude/…` branches on GitHub (all already in main or abandoned, incl. an unmerged Nov 2026 tour-guide server that doesn't fit the no-server design) | Codex or the owner | none | GitHub branches only, no files | Owner approved deleting them (Dec 11). Claude's environment refuses branch deletion. Keep `main` and any branch with an open pull request; merged `claude/collab-notes` and `claude/depth-menu` can go too. |

For a handoff, include the commit, tests run, remaining concerns and who will handle the next edit or release. Keep longer-term ideas in the Open threads and ideas section of CLAUDE.md.
