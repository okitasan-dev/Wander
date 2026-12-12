# Wander task handoffs

Check the owner's current assignments and open pull requests too. This file only reflects work recorded in this checkout. Share new assignments with both sessions before parallel editing. When a task finishes, remove its row after the handoff.

| Task | Editor | Branch or PR | Files and sections | Status and next step |
| --- | --- | --- | --- | --- |
| Prompt cleanup across every search type: no repeated rules, other countries' examples only in that country (the owner's request) | Claude | `claude/prompt-cleanup` | index.html: prompt builders (`FOOD_RULE`, `typeNote`, `FOCUS`, `applyFocus`, `guidePrompt`, `tourPrompt`, `tripPrompt`, `farPrompt`, `swimPrompt`, `askPrompt`/`ASK_SHOW`, `spotPrompt`, `histPrompt`) | Implemented and tested (provisionally 3.67.2), [#12](https://github.com/okitasan-dev/Wander/pull/12). Next: Codex reviews #12, then the owner's approval. Please avoid editing prompt text until this lands. |
| Delete old `claude/…` branches on GitHub (all already in main or abandoned, incl. an unmerged Nov 2026 tour-guide server that doesn't fit the no-server design) | Codex or the owner | none | GitHub branches only, no files | Owner approved deleting them (Dec 11). Claude's environment refuses branch deletion. Keep `main` and any branch with an open pull request; merged `claude/collab-notes` and `claude/depth-menu` can go too. |

For a handoff, include the commit, tests run, remaining concerns and who will handle the next edit or release. Keep longer-term ideas in the Open threads and ideas section of CLAUDE.md.
