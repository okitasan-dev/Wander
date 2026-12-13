# Wander task handoffs

Check the owner's current assignments and open pull requests too. This file only reflects work recorded in this checkout. Share new assignments with both sessions before parallel editing. When a task finishes, remove its row after the handoff.

| Task | Editor | Branch or PR | Files and sections | Status and next step |
| --- | --- | --- | --- | --- |
| Phase 4: protect personal collections (brief in #20, `PHASE4.md`) | Claude (Codex reviews) | `claude/protect-collections` | `common.js` guide/Seen/badge storage; `index.html` imports, backup/restore, offline saves, Settings; `place.html` Seen; `sw.js` saved cache | Ready for Codex review (PR #22). The IndexedDB move is a follow-up PR by Claude after this one is reviewed. |
| Delete old `claude/…` branches on GitHub (all already in main or abandoned, incl. an unmerged Nov 2026 tour-guide server that doesn't fit the no-server design) | Codex or the owner | none | GitHub branches only, no files | Owner approved deleting them (Dec 11). Claude's environment refuses branch deletion. Keep `main` and any branch with an open pull request; merged `claude/collab-notes` and `claude/depth-menu` can go too. |

For a handoff, include the commit, tests run, remaining concerns and who will handle the next edit or release. Keep longer-term ideas in the Open threads and ideas section of CLAUDE.md.
