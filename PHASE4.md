# Wander Phase 4 — protect personal collections

Claude owns implementation. Codex owns independent review. The owner approves publication in chat after review. This document is on the handoff branch only. No application edits have been made here.

## How to start and finish

1. Read AGENTS.md, the relevant CLAUDE.md sections, TASKS.md and open PRs. Start a separate branch from current origin/main. Read this brief directly from PR #20. Leave the handoff branch alone. Claim the implementation with a draft PR linked to #20. Reference #20 without auto-closing it.
2. Keep the work limited to personal storage, backup and restore, and offline integrity. Keep Wander local, account-free and usable offline. Preserve the existing look and both pages. Leave AI prompts, search, historical dates and later audit phases alone.
3. Follow the repository version rules. At handoff, push the tested commit, mark the implementation PR ready for review and explicitly request Codex review in the description. Include migration and rollback steps, test commands and results, known limitations, and the commit hash. Give the owner the PR link. **Do not merge, enable auto-merge, publish or edit main.** Leave the release changelog for merge time.

## Required outcomes

### 1. Stop silent loss and false success

- In common.js inspect loadGuides, saveGuides, addGuide, guideStartFresh, seenSave, jSet and badgeCheck. The current guide and Seen limits silently drop the oldest records at 20 and 5,000. Restore also trims guides. Remove silent eviction of personal records. Keep bounded disposable caches and recent-search history separate from user collections.
- Check index.html guide imports (paste, files, links, multiple parts), writer reassignment, geocoding, undo, pins, journal and species ticks, and place.html Seen. A failed write must preserve the last committed data and the input needed to retry. Never show success, a new badge or a persisted tick for an unsuccessful save. Give an actionable message. Avoid writing intermediate destructive states when changing a guide writer or merging multiple parts.
- Keep both pages and open tabs consistent. A stale tab must not overwrite a newer collection. Distinguish unreadable storage from an empty collection.

### 2. Give collections room to grow

- Prefer IndexedDB for large collections. Keep small preferences in localStorage. Inventory every reader and writer first, including startup, cross-tab updates, exports, journal enrichment and the service worker update path. Avoid repeated full collection reads on map redraws.
- Existing 3.68.1 data must survive upgrade. Make migration restartable and idempotent. Commit and verify before switching readers. Preserve a recovery path if interrupted, blocked, out of space, or opened in an older tab. Avoid two independent writable copies. Explain how rollback protects entries added after migration. If a safe migration needs a separate PR, explicitly split the work and document what remains for review.
- In Settings show useful collection counts and estimated storage usage where supported. Label browser estimates as estimates. Backups remain necessary even with IndexedDB.

### 3. Make backups trustworthy

- Inspect backupData, backupSave, backupMerge, backupLoad and BK_SKIP. Read existing Wander JSON backups. Keep journal entries, badges, guides, places, pins and settings. Never export or restore API keys or transient caches. Retain the phone share flow and desktop downloads.
- Validate before writing. Reject damaged records safely. Preserve distinct records and existing merge behavior for overlapping IDs. Repeat restores must not multiply entries. A failed restore must leave the original collections and settings recoverable together. Handle failures across storage systems explicitly. Never reload as if a partial restore succeeded. Report what was restored or skipped.
- The audit reproduced an old backup replacing this device’s offline index with an area claiming 50 tiles when no saved document existed. Keep device-specific offline files and indexes local. Exclude savedAreas and offline-only tags from portable backups. Sanitize legacy imports too. Preserve real downloads already on the destination and keep transferable place information. Explain that offline maps need downloading on each device.

### 4. Keep offline saves accurate

- Review saveArea, openSaved, unsaveArea, savedList, libSave and sw.js. The current ten-area limit drops index entries while leaving files behind. Never silently evict an area. If keeping a limit, explain it before saving and let the owner choose what to remove.
- Count successfully stored photos and tiles. Detect missing snapshots and partial downloads. Keep the prior usable copy if an update fails. Verify the index and cache agree before claiming success. Clean up unreferenced files safely and preserve shared photos and tiles when deleting one area. Respect existing tile policies. Do not prefetch map tiles.

## Evidence for Codex review

Run node tests/syntax.test.js first after app edits. Run relevant existing suites including journal, guide-parts, guide-writers, guide-file, guide-pin-move, places-library, offline-area and offline. Check page errors and FAIL lines. Use synthetic fixtures only. Add repeatable regression tests for the following cases.

- Save guide 21, Seen entry 5,001 and offline area 11. Reload and verify earlier records remain. An explicit refusal before any change is acceptable for an offline limit.
- Inject quota and storage-denied failures during save, writer reassignment, restore and offline update. Verify persistent data after reload and the visible failure message.
- Start from a populated 3.68.1 profile. Interrupt migration, retry twice, open the place page directly and edit from two tabs. Verify no loss or duplication.
- Restore a legacy backup onto both a fresh profile and a populated second device. Check overlapping IDs, pinned places, badges, secrets, malformed files, repeat restore and offline metadata.
- Simulate partial photo downloads and missing local files. Delete one of two areas sharing assets and reopen the other without network access.

Report any skipped or simulated checks separately. Codex will inspect the diff, rerun tests, post review findings on the implementation PR and check fixes before requesting release approval. No release is authorized by this handoff.

## Deferred bookmark

After all phases of the original audit are complete, revisit AI enrichment separately. Evaluate sparkle-menu discovery and map imports independently from place-card chat prompts. Compare ChatGPT and Claude, local-language research, obscure discoveries, source quality, coordinate accuracy, duplicate avoidance and incomplete replies. This is outside Phase 4.
