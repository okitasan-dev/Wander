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

## Implementation guide for the remaining phases

The [original 3.68.0 audit](AUDIT-3.68.0.txt) is preserved verbatim. Its observations and timings describe that release. The section references below let a new session read only the relevant portion. Code pointers refer to 3.70.0. The checks below are proposed acceptance tests, not claims about current behavior.

### 5 · Which building existed here? (1B)

Reproduce the audit's fictional society founded in 1880 whose current hall was built in 1950. The earlier logic selected 1880 even with an explicit construction date. [#21](https://github.com/okitasan-dev/Wander/pull/21) fixed money, measures and counts being misread as years. It did not settle which date belongs to which entity.

Trace the slider and cards through `index.html` (`oldestYear`, `factsFor`, `updateMap`), `common.js` (`oldestYearOf`, `tlYearOf`, `timeline`) and `place.html` (`qTimeline`, `timelineEvents`). Separate founding, first occupancy here, construction, rebuilding, closure and demolition. Retain evidence, precision and uncertainty. Prefer relevant structured facts. Keep institutional history visible without using it to backdate a structure.

Check 1900, 1949 and 1950. Only the last can show the current hall. Test a move, a rebuild, closure before demolition, conflicting sources, approximate and unknown dates. Compare pins, cards and timelines. Discuss ambiguous boundary rules before choosing them.

### 6 · Show useful information early (3C)

The original Nature overview waited for eleven operations. Inspect `loadNature`, `mergeGbif` and `natureAreaHTML` in index.html. Let elevation, geology, initial species, later GBIF results, soil, climate and watershed appear independently. Cancel or ignore obsolete responses. On place.html trace the main image request independently of historical detail and timeline work.

Delay and fail one provider at a time. Confirm other sections and the main photo appear promptly. Switch location and mode mid-request and check that late results never populate the new view.

### 7 · Cover dense areas without repeating work (2A, 3A–B)

Review `refresh`, `loadNearby`, `geosearch`, `nearbyOSM` and `mergeDupes` in index.html. Verify current source caps against the audit table. Measure requests and coverage first. Reuse recently searched geographic sections by source, mode, language and freshness. Track failures separately from empty results. Prioritize uncovered ground. When a provider hits its cap, try bounded pagination or subdivision where allowed. Show initial results immediately and keep sparse searches cheap.

Compare dense and rural fixtures, overlapping walks and retracing steps. Measure unique correct discoveries, requests, time to first results and duplicate processing. The original desktop duplicate-only benchmark was about 9/46/97 ms at 250/1,000/2,000 similar names. Reproduce before optimizing. Compare nearby candidates incrementally, cache distant results and skip unchanged comparisons on heading changes. Preserve distinct neighboring plaques.

### 8 · Search this area (4A)

Build on Phase 7. Inspect `initMap`, `updateMap`, `setManual` and `refresh` in index.html. Offer an explicit action for the visible bounds. Preserve the selected spot, GPS and existing Nearby radius behavior. Avoid automatic searches on every pan.

Pan into an adjacent area without triggering requests, search once, verify coverage at the edges, pan again during loading and return to Nearby. Check that the original position survives and overlapping results stay unique.

### 9 · Lost places and historical connections (2B–C, 4B, 4D)

Start with former names, previous uses, demolished structures and shared architects. Review Wikidata facts and OpenStreetMap lifecycle tags in `loadFacts`, `osmFacts` and `mergeOSM`. Verify the same site before pinning. Preserve the audit's longer list of historical relationships for later evaluation.

Offer an optional vanished-places layer with distinct markers tied to Phase 5 dates. Show lifespan, fate, replacement, source, historical photo and the existing history investigation action when available. Use verified structured facts to explain original use, surviving details and connections on thin cards without an AI call.

Review `loadPhotos` and `matchPhotos`. Prefer explicit Wikidata images, then article images, specific Commons categories, subject metadata and finally geographic/title matches. Label weak matches “Nearby view”. Look for historical images without geotags in categories.

Test a vanished theater and its replacement across slider years, two similarly named neighboring sites and an uncertain address. Verify attribution, avoid speculative pins and keep the default map uncluttered.

### 10 · Optional individual saves and notes (4C, 4E)

Discuss lightweight Want to visit, Want to investigate and Favorites filters. Keep individual discoveries independent of Seen and saved areas. Consider a private observation, reference or URL per place. Itinerary building can wait. Trace journal and card actions on both pages, common.js storage and index.html backup functions.

Verify a save never ticks Seen. Test edits, deletion, failed writes, older backups and round trips on another profile. Keep notes out of outgoing prompts and public links.

### 11 · Optional Nature interpretation (5)

Review `gbifSpecies`, `dedupeTaxa`, `mergeGbif` and `natureAreaHTML`. Explain observation dates, recent versus historical evidence, seasonal relevance, observed versus potentially present species, geographic uncertainty and visible geological features.

Test one iNaturalist observation also returned by GBIF, an old record, missing dates and obscured coordinates. Avoid double counting, implying current presence or exposing sensitive locations.

### Throughout (6–7)

Extract focused responsibilities only as related work warrants it. Preserve static hosting, visual design, History and Nature modes, map choices, journal, badges and account-free use. Avoid unnecessary controls and new infrastructure. Retain outage, storage and restore coverage. Add date, density, long-walk and overlap fixtures as each phase lands. Consider a shared core PR test run.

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
