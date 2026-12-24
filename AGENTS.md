# Working together on Wander

Claude and Codex share these rules. Read the relevant sections of [CLAUDE.md](CLAUDE.md) for the file map, design decisions, data sources and test guide. Keep those details there and update shared working rules here.

## Before editing

1. Check git status and preserve existing work. Use your own checkout or isolated session. Start new work from current origin/main on a separate branch such as claude/map-filters or codex/map-tests. A dedicated session branch is fine.
2. Check [TASKS.md](TASKS.md), open pull requests and the owner's latest assignments. A branch-local edit is invisible to the other agent until shared, so **claim a task by opening a draft pull request as soon as you start** (title says what and which files or sections); the other agent sees it at once. Neither agent can read the owner's chats with the other: anything the other needs to know goes in the repository (a pull request, its comments, or these notes). If you cannot see current assignments, say so and confirm any likely overlap with the owner.
3. Agree on one editor per area. Identify specific functions or sections in index.html and styles.css. If work overlaps, let one agent edit while the other reviews or writes separate tests. Review requests are read-only unless the owner asks for edits.

## Before handing off

- Review the diff. Avoid unrelated formatting. Run node tests/syntax.test.js first for app changes, then the relevant tests in CLAUDE.md. Check completion, FAIL lines and page errors. Report skipped and blocked checks separately.
- Prepare a pull request against main and handle GitHub steps for the owner when access permits. Never push directly to main or enable automatic merging.
- In chat, summarize the changes, test results and outstanding risks in plain language. Link the pull request and ask whether to publish this update. Wait for explicit approval in that conversation. A clear “go ahead” in reply applies only to the described update.
- After approval, verify the reviewed changes still match the pull request and check the latest main. If the scope or risks change, explain and request fresh approval. Respect required checks and reviews. Merge the approved commit, confirm it reached main and report deployment status separately. If blocked, explain the specific step that needs help.
- Merge overlapping changes one at a time. The agent preparing the next app change for merge must first integrate the latest main, preserve both sets of edits, choose the next version (**pick the number at merge time**, the next one above main's, not when starting, so parallel branches don't claim the same one), and retest the combined result. Coordinate version edits with the other agent. Documentation-only changes leave the app version alone.
- **Reviews go on the pull request** as a review or comment, not only in chat, so the author sees them.
- Record released changes once in [CHANGELOG.md](CHANGELOG.md), **written at merge time** by whoever merges (lines added on every branch clash on merge). Keep secrets and private locations out of all shared notes.

## Project rules

- **Bump the version on every app change.** Use major.minor.patch for big / medium / small changes. The version lives in these places, all of which must match:
  - `common.js`: `const WANDER_VERSION = 'x.y.z'` (shown in the footer)
  - `index.html`: `<script src="common.js?v=x.y.z">` and `<link href="styles.css?v=x.y.z">`
  - `place.html`: `<script src="common.js?v=x.y.z">` and `<link href="styles.css?v=x.y.z">`
  - `sw.js`: `const APP = 'wander-app-vx.y.z'` (a new cache name makes phones fetch the update)

  Quick way (touches only those four spots, not the version notes in code comments, which a plain `s/OLD/NEW/` used to rewrite): `sed -i -E 's/(\?v=|WANDER_VERSION = .|wander-app-v)OLD/\1NEW/g' index.html place.html common.js sw.js` (dots in OLD as `\.`).
- **Credit every new data source** in the footer in `index.html`. Nature-only credits go in the `.nat-only` span.
- **Use as many quality sources as possible**, as long as they don't hurt speed. Merge sources rather than replacing them: the same place or species from two sources becomes one entry.
- **Keep the interface minimal, and add no × close buttons** (the owner). Sheets and menus close with a tap outside, a swipe down, Escape, or a click on the handle on a computer. A few older small windows still have a ×; × that removes a list entry or clears a filter is fine.
- **Write for the owner in plain language,** and test before pushing (see Testing).
- **AI prompts: a personal project, worded plainly** (3.57.1, the owner). Wander is the owner's own app for personal interest and research. The prompts don't call it an app or explain why the owner wants the results (no "for my app", "for my own use", "kept quiet about"): they ask for data "I can load into my map" and head lists "What I already have". Keep what shapes the answer (the museum exhibit, the trip-planning page, what to look for), where to search (local sources and languages, enthusiasts' pages) and the data format; leave out explanations that change nothing, or turn them into plain instructions. Keep the History prompt's sensitive-site guidance. 3.57.2 trimmed every prompt this way (no "I use it to place the pin", "so I can tell whose writing is whose", "so be honest"; the earlier-guides heading is "ALSO ALREADY HAVE").
- **AI prompts: say each rule once, and only this country's examples** (3.67.2, the owner). A rule or list goes in one place per prompt (the food rule, the theme list); a focus or note refers back to it rather than repeating it. A source or example that belongs to one country (老舗, 聖地巡礼, Sanborn maps, the PCT, James Beard, Royal Warrants…) goes in a `{cc: …}` map read with `here()` (or a `state.cc` check), not in text every country gets. Run `node tests/prompt-hygiene.test.js` after any prompt change.

## Secrets

**Never commit a key** (eBird or any other). Keys live only in the app's Settings on the owner's phone (`localStorage` `wander.ebirdKey`). The repo is public. The eBird test reads `WANDER_EBIRD_KEY` from the environment and skips itself without it.
