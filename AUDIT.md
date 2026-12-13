# Wander audit handoff

**Next up is Phase 5, historical dates and the year slider.** This snapshot follows the 3.70.0 release on 13 December 2026. Check current main, [tasks](TASKS.md) and open PRs for newer work. This roadmap records priorities. The owner decides when to start and publish each change.

## Released work

| Phase | What shipped | Evidence |
| --- | --- | --- |
| 1 | Improved place filtering, kept distinct plaques and sights separate, refined matching marker positions | [#16](https://github.com/okitasan-dev/Wander/pull/16), [#17](https://github.com/okitasan-dev/Wander/pull/17) |
| 2 | Started nearby searches sooner, spaced out address requests and cancelled stale searches | [#18](https://github.com/okitasan-dev/Wander/pull/18), 3.68.0 |
| 3 | Reported incomplete results, added retries and filtered obvious events during source outages | [#19](https://github.com/okitasan-dev/Wander/pull/19), 3.68.1 |
| 4 | Protected personal collections, backups and offline saves. Added optional IndexedDB storage for guides and Seen | [#22](https://github.com/okitasan-dev/Wander/pull/22), 3.69.0 and [#23](https://github.com/okitasan-dev/Wander/pull/23), 3.70.0 |

The earlier “What was here before?” feature had its own phase numbering. [#20](https://github.com/okitasan-dev/Wander/pull/20) is a reference brief only. Leave it unmerged.

GitHub Pages confirmed deployment of 3.70.0 at f362fc9. Direct live verification returned HTTP 403 from the development environment. Syntax and ten Chromium suites passed with local Leaflet fixtures. Other browsers remain unverified. Publishing did not migrate anyone's data. Before opting in under Settings → Backup, export a backup and close other tabs. Move back before downgrading if the latest collections fit.

## Remaining app audit

| Phase | Work | Priority |
| --- | --- | --- |
| 5 | Historical dates and accuracy of the year slider | High |
| 6 | Progressive Nature and place-page loading | High |
| 7 | Geographic caching and adaptive discovery | High |
| 8 | Search the visible map area | High |
| 9 | Former buildings, lost places and historical connections | High |
| 10 | Individual saved discoveries and research notes | Optional |
| 11 | Additional nature interpretation and data quality | Optional |

**Suggested first check for Phase 5.** [#21](https://github.com/okitasan-dev/Wander/pull/21) already addressed money, counts and measures mistaken for years in 3.68.2. Trace how source dates reach cards, timelines and slider filters. Test a rebuilt building, a demolished site, an approximate date and a place with no reliable date. Compare the pins and list immediately before, at and after each known boundary. Report reproducible discrepancies and discuss ambiguous cases before changing behavior. Leave working features alone.

## Separate AI enrichment audit

Return to this after the original audit, once the owner has decided whether to pursue the optional phases. Compare ChatGPT and Claude using the same locations. Check local-language sources first where appropriate, translate findings into English and verify citations. Include obscure places, duplicate results and incomplete replies.

- **Sparkle menu** should bring discoveries into Wander. Check coordinates, real locations versus events, duplicate handling and import recovery.
- **Place cards** can keep discoveries in chat. Preserve the two depth choices. Favor a story, early facts, varied authentic images, maps and useful follow-ups where supported. Skip quizzes, checklists and curatorial notes.
- **Address history** should distinguish the exact property, other units, neighbors and wider context. Allow brief results when evidence is sparse. Test a landmark and an ordinary storefront. Avoid repeated images or stories.

## Working with the owner and Claude

Follow [AGENTS.md](AGENTS.md) and the relevant sections of [CLAUDE.md](CLAUDE.md). Keep the app useful both at home and on location. Explain meaningful tradeoffs plainly. Recommend changes only when there is a clear benefit.

1. Check assignments first. Use one editor per area, a separate branch from current main and a draft PR to claim implementation. Share cross-agent instructions on GitHub. Review requests are read-only unless the owner assigns fixes.
2. Run `node tests/syntax.test.js` first for app edits, then relevant suites. Check completion, FAIL lines and page errors. Report limitations. Post review findings on the PR.
3. Handle GitHub steps for the owner. Summarize the tested changes and risks in chat, link the PR and wait for explicit approval to publish that update. Recheck main and the approved changes before merging. Record app releases in [CHANGELOG.md](CHANGELOG.md), verify the merge and report deployment separately.
