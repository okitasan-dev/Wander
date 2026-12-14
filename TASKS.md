# Wander task handoffs

Check the owner's current assignments and open pull requests too. This file only reflects work recorded in this checkout. Share new assignments with both sessions before parallel editing. When a task finishes, remove its row after the handoff.

| Task | Editor | Branch or PR | Files and sections | Status and next step |
| --- | --- | --- | --- | --- |
| Delete old `claude/…` branches on GitHub (all already in main or abandoned, incl. an unmerged Nov 2026 tour-guide server that doesn't fit the no-server design) | Codex or the owner | none | GitHub branches only, no files | Owner approved deleting them (Dec 11). Claude's environment refuses branch deletion. Keep `main` and any branch with an open pull request; merged `claude/collab-notes` and `claude/depth-menu` can go too. |
| History sheet replaces the year slider (Still here · Vanished · Both, "from before" cut-off, vanished grouped by when they went, wider free sources, then the Vanished prompt) | Claude | `claude/vanished-history` | `index.html`: thenYear/thenShow, toolsHTML/toolIconsHTML, statusChoices, ONLY/onlyOK, discoverLost, render's then logic, walkStops, FOCUS.history.vanished; `common.js` placeDates/historyOf if needed; tests historical-dates, walk-then | Done: merged as 3.76.0 (PR #33). Owner chose these changes over HISTORY-HANDOFF.md's period filters (Dec 14). Codex: please leave these sections alone. |
| AI guide sheet restyle (Create guide · My guides tabs as a segmented control, locality cards, chevrons, pill actions, tidier research history) | Claude | `claude/guide-library-ui` | `index.html`: the guide sheet CSS (.gbar….gall), `#guide` tab and search markup, nearbyResearch/guideLibrary row text only | Draft PR, awaiting the owner's approval. Codex: please leave these sections alone until it merges. |

For a handoff, include the commit, tests run, remaining concerns and who will handle the next edit or release. Keep longer-term ideas in the Open threads and ideas section of CLAUDE.md.
