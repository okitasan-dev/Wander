# Wander · Discover what used to be here

**Handoff to Claude · Phase 9 refinement before Phase 10 · baseline 3.75.1**

The owner will have Claude implement this. Read this brief from draft PR #32, then start a separate implementation branch from current main. Follow AGENTS.md, check TASKS.md and open assignments, and claim the relevant sections in a draft PR. Leave #32 unmerged. Use the usual owner review and explicit publication approval. See AUDIT.md phases 5 and 9 and AUDIT-3.68.0.txt sections 1B, 2B–C and 4B/D for background. This brief supersedes the slider interaction.

## The experience we want

“I want to look around an area and see what used to be there, even if it was never famous.” The owner finds the single-year slider awkward and easy to miss discoveries with. Someone arriving in an unfamiliar neighborhood should be able to see **every documented vanished place in the results without knowing a year first**, then narrow by era if curious. A short, sourced glimpse of everyday life is valuable. Keep AI research economical.

## Replace the slider with one History control

- Reuse the clock under the map in History mode. Give it an accessible label and a compact sheet that stays reachable even with zero results. Remove duplicate status choices from regular Filters. Keep its other controls working in combination with History.
- Two checkboxes, **Still here** and **Vanished**, both on by default. Keep at least one selected. Both includes uncertain status. A single choice requires positive evidence of that status. No third All places or Default button. Keep vanished pins distinct. Status refers to today even when filtering an earlier period.
- Allow multiple periods. Suggested starting bins are **Before 1800**, **1800–1849**, **1850–1899**, **1900–1924**, **1925–1949**, **1950–1974**, **1975–1999**, **2000–present**. All years is unrestricted and includes undated records. With periods selected offer **Include places with unknown dates**. Keep date uncertainty separate from status uncertainty.
- Match evidence of existence at this site during **any** chosen period. Combine that result with status and other filters. Count each place once. Highlight the clock for active restrictions, show removable chips above the list, provide Reset and a result count. Keep pins, cards, counts and walks consistent. Keep Nature unaffected.
- Preserve existing explicit standing/vanished preferences where possible. Remove stale slider state and avoid hidden restrictions after reload or reset. Test with older guides and saved areas.

## Put the evidence on the card

Show lifespan or documented dates and fate at a glance. Distinguish construction, opening, closure, moving, abandonment, demolition and rebuilding. A business can close while its building survives. Lack of a demolition date alone cannot prove survival. Preserve approximate dates and conflicting evidence. A single 1937 directory entry means “Documented in 1937”. Two sightings establish two dates, with no guarantee of continuous occupancy. Keep a confirmed vanished place with unknown dates discoverable.

Where supported, show what replaced it, what survives, a credited historical photo, source links and **What was here before?** for optional deeper research. A compact chronological “At this location” list linking distinct occupants is a useful enhancement if evidence establishes the same site. Never join neighbors by name or distance alone. Protect distinct lifetimes during guide import and duplicate merging. Retain conservative pin checks. A record can be historically convincing while its address remains unresolved.

## AI enrichment across countries

Version 3.75.1 already separates **Vanished places** from **Ghost towns & abandoned places**. Preserve both. The latter focuses on visible remnants. Around me → Everything should make a light pass for overlooked local history. The dedicated Vanished focus should favor breadth and short entries. Keep the existing sensitive-site guidance.

**Do not put a checklist of venue types or country-specific examples into these discovery instructions.** It can steer the model toward one culture and waste searches. Replace the current venue list in the vanished focus. Suggested direction, adapting existing text to avoid duplicate instructions:

> Look for ordinary places that mattered locally, even if they were never famous. Let the area's own history and local-language sources guide what you find. Seek varied evidence of how people lived, worked, gathered and moved around. Favor trustworthy collections covering several sites. Prioritize new discoveries and earlier occupants of known sites. Check historic addresses against the modern site and cite the evidence. Leave uncertain dates open.

Keep known-place context compact. Avoid repeated address-by-address research. Use existing Quick and Deep choices. Suggested **soft budgets for Vanished only**, replacing conflicting generic targets, scaled down for small areas:

| Mode | Web searches | Discoveries if supported | Per entry | Photos |
| --- | --- | --- | --- | --- |
| Quick | 5–8 | 10–15 | 1–3 sentences | When readily available |
| Deep | 12–18 | 20–30 | 2–4 sentences | Seek selectively |

Stop early when evidence runs out. No padding or extra research to fill optional fields. These instructions cannot enforce token limits in external AI tools. Keep Everything lightweight. Filtering should never call AI. If adding evidence fields, preserve them across parsing, merging, storage, export and reload. Never force a documented year into built or gone.

## Give Old map its own controls

Only show the edition control when Old map is active. USGS currently uses the slider year or 1900. Investigate actual local editions first. If unavailable, clearly label the requested year and nearest available map behavior. Japan currently stacks 1945–50 and 1961–69 aerial imagery. Offer those periods where supported. Keep the street fallback and unavailable-area notice. Map imagery choices and historical place filters should never change one another.

## Implementation and verification pointers

- In index.html trace thenYear, thenShow, statusChoices, onlyOK, render, walkStops, updateMap, historyOf, historyLabel, discoverLost, oldYear, oldOverlays and oldMapYearSoon. The current default explicitly hides vanished rows and the extra Wikidata lookup is gated by slider/filter state. Address both. Reuse bounded discovery and caching. Changing periods should filter local data without repeating network searches.
- Inspect FOCUS.history, applyFocus, guidePrompt, tourPrompt and tripPrompt. In common.js inspect placeDates and guide normalization/merge. Preserve Phase 5 date precision. Check place.html for consistency.
- Confirm ambiguous rules with the owner before changing them, especially same-year transitions, partial lifespans and how a surviving structure with a vanished use is classified. Phase 5 treated the known loss year as exclusive. Leave speculative approximate pins and new external services for separate discussion.
- Run node tests/syntax.test.js first. Update slider-specific assertions in historical-dates and walk-then while retaining the evidence tests. Exercise lost-sites, categories, visible-area, map-layers, features-336, focus-searches, prompt-hygiene and relevant guide round trips. Report failures, skips and live-data limits separately.

**Acceptance examples** — A theater from 1912–1968 and its 1971 replacement both appear with unrestricted dates. Vanished alone finds the theater. Selecting 1925–1949 includes it even though it opened earlier. A 1937-only record matches that period without inventing a lifespan. Test disjoint periods, uncertain status, no dates, adjacent similarly named sites, zero results, reload, phone and tablet. Verify that switching map editions leaves results unchanged. Compare actual Quick, Deep and Everything prompts across locales for anchoring, contradictory budgets and redundant instructions.
