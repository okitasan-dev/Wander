# Phase 3 — What was here before?

**Claude owns implementation and testing.** Codex prepared this brief against Wander 3.65.1 (9b75a59). Start from current main and follow AGENTS.md for a separate implementation PR and owner approval before publishing. The brief can be read directly on the documentation branch. No app release is part of this handoff.

## What the owner wants

Let someone at home or on foot pick a specific spot and discover earlier buildings, businesses and streetscapes, even where Wander has no named place. The owner liked the ordinary storefront trial because it uncovered meaningful neighborhood history despite identifying few tenants. Preserve that experience and make the geography of each finding clear.

## Proposed interaction

Offer **What was here before?** as one separate action. On a place card put it below the three depth options, separated by a divider. On a dropped pin and the dock, put it inside **What's here?** alongside the existing choices. Opening it shows three one-time ChatGPT links and a way back. Only selecting a link sends a question to ChatGPT. Keep the standard ChatGPT tap, depth preference and tick unchanged.

| Choice | Short description | Main result |
| --- | --- | --- |
| Buildings & Land | See what stood here and what came before it. | A history of this footprint and landscape |
| Businesses & Occupants | Trace the shops and people behind this address. | A sourced address history with gaps |
| Through the Decades | Walk the same block in different years. | Comparable views of one stretch of street |

Keep this first version in chat. Defer historical pin imports, map overlays and integration with the existing year slider. Leave the sparkle guide, Claude links, photo sharing and ordinary spot questions intact.

## Prompt kit

Compose the location, common instructions, **one** research section and the closing below. Adapt wording to fit the existing encoded link budget. The blocks are suggested prompt text, ready to try together in a fresh chat.

### Location

> What was here before? Investigate [place or map pin] at [latitude, longitude], [address and local spelling if available], [area]. [Nearby landmarks, if useful, are orientation clues.] [Remote or on-foot context.] Write in [preferred language]. Search local-language sources too, retaining original names with translations. Check the location against street names, historical numbering, parcel changes and unit boundaries. If the pin falls between addresses, show the plausible candidates and explain the uncertainty.

### Common instructions

> Open with a genuine photo gallery and a short story about the most surprising supported discovery. Follow immediately with an At a glance table tailored to the investigation. Use the requested chronology or comparison as that table. Start at the exact spot. If records are thin, expand to the property, then roughly 100 m along the block, then up to 500 m for neighborhood context. Label each finding by location and confidence. Keep nearby discoveries separate from exact matches. Link claims to original records where possible. Explain conflicts, leave gaps visible and distinguish documented evidence, recollections and inference. Never invent details or claim to have accessed unavailable records. Respect sensitive sites and avoid identifying private residents.

### Buildings & Land

> Work backward through the site's successive uses. Show a dated, illustrated timeline of construction, demolition, displacement and changes in use. Compare historical surveys, fire insurance maps, permits, aerial photographs, archaeology and community histories. Trace vanished streets and former structures on a map with approximate positions clearly marked. Explain the lives affected by each change. Where evidence permits, explore Indigenous land use, waterways, terrain and ecology before urban development. Point out surviving physical clues visible from public places.

### Businesses & Occupants

> Build a chronological table by exact address and unit with business name, trade, first and last documented appearances, evidence and confidence. Give opening and closing dates only when verified. Two listings alone cannot establish continuous occupancy. Check reverse directories, phone books, licenses, newspapers, ads, menus, storefront photographs and community archives. Search address variants and follow each business through name changes or moves. Illustrate even short-lived shops and tell the stories of public-facing proprietors. List other units and nearby businesses separately by address. Show clues still visible in the facade or pavement.

### Through the Decades

> Walk the same short stretch of street in several well-documented periods and today. Name the intersections and direction of travel. Start with a comparison table by year and address. Try the 1920s, 1950s, 1980s and today, substituting better documented years when needed. Use dated directories, maps, transit records, photographs and advertisements. For each stop show what was on either side, how people got around, what changed and what survived. Match images by viewpoint and flag differences. Offer a decade selector or timeline and a map of earlier storefronts. Keep the same reference points across periods. Where streets moved or vanished, explain how you matched them. Leave undocumented storefronts unknown.

### Closing

> Use rich visuals directly in chat where supported. Include captioned archival images, then-and-now pairs, an interactive map and an illustrated timeline when useful. If controls are unavailable, use dated panels, tables and links to original viewers. Label diagrams and reconstructions. Highlight overlooked details, link a short archive of the best sources, and close with a photograph, a brief reflection and three illustrated follow-up choices, tappable where supported. Skip quizzes, flashcards, checklists, discovery trails and curatorial notes.

## Implementation notes for Claude

- In index.html reuse the behavior of chooseDepth and depthClose. Keep GPT_DEPTHS limited to the saved depth options. Track the research choice separately. Back returns to the previous menu without launching a chat.
- Use the card's own coordinates, the dropped pin's coordinates or the position captured by hereOpen. Reuse spotWire and spotInfo for available address clues. Allow coordinate-only launches when lookup fails. Ignore stale lookups after moving pins. Never substitute live GPS for a remote target.
- Use a shared history prompt builder. The existing spotPrompt requests map JSON and askHref expects a findItem key that a raw pin lacks. Share the link and copy behavior without requiring a fake card or adding import instructions.
- Keep native links and the complete copy fallback at 6,000 encoded URL characters. Prepare links before activation, avoid asynchronous popups and preserve manual selection when clipboard access fails.

## Acceptance checks

Run node tests/syntax.test.js first. Extend tests/features-336.test.js, tests/whats-here.test.js and tests/drop-pin.test.js as appropriate. Run settings-fold, depth-help and style too. Intercept outgoing links in browser tests.

- Exercise all three choices from all three entry points. Verify the decoded target, language and selected research section. Test an unnamed pin, a delayed lookup, changing pins and GPS while exploring remotely.
- Verify normal taps and saved depth after Back, dismissal, selection and reload. Exercise long non-Latin addresses and clipboard denial. Check existing photo, optional question, Claude and guide behavior.
- Check narrow screens, iPad panel scrolling, both themes and styles. Preserve outside tap, scroll, Escape, keyboard navigation and focus return. Ensure all choices stay reachable near screen edges.
- Compare Buildings & Land at Los Angeles Union Station, 800 N Alameda St, with Businesses & Occupants at 4734 Hollywood Blvd, Los Angeles. Use that same ordinary address for the first Through the Decades trial. Check whether different years really describe the same block and whether a sample of tenants can be traced to dated sources. Try a pin between shops to test uncertainty.
- The owner tried the storefront concept. Through the Decades still needs a live trial. Report live ChatGPT and iPhone results separately from automated tests, including anything untested. Rich controls vary by chat client.

Record the implementation PR in TASKS.md and remove the assignment when complete. Leave release numbering and the changelog to merge time.
