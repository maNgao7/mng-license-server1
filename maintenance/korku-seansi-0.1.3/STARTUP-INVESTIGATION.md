# Korku Seansı startup patch — 8 December 2026

Changed source only:

- `../launcher/source/lib/market-package.cjs`
- `../launcher/source/tests/market-startup-cache.test.cjs` (new)

No main.js/shared helper changes, publishing, real Launcher shutdown, or user-game shutdown. Investigation artifacts and fixtures are confined to this directory. The encrypted Launcher configuration was not opened. Steam was read only.

## Reproduction and measured stages

Read-only active package source: `C:/Users/User/AppData/Roaming/mng-tiktok-game/games/.game-library/korku-seansi/versions/bf9fb136-a35a-43a6-8260-5e3a656871f2`, mod 0.1.2. Real Steam demo: `D:/SteamLibrary/steamapps/common/Last Call Market Demo`, build 27201904; 242 indexed base files, 285,098,368 bytes. Owned support package: 2,023 indexed files, 74,955,691 bytes.

All timings are individual local samples; cold means a fresh private game copy, not an OS disk-cache flush. Original source was saved in `baseline-market-package.cjs.txt` before editing. `measure.cjs` uses that source for the baseline and instruments the real hash function; it never substitutes file contents or verification results.

| Stage | Original | Final | Original content hashes / bytes | Final content hashes / bytes |
| --- | ---: | ---: | ---: | ---: |
| Cold prepareLaunch | 8.878 s | 6.472 s | 4,523 / 719,538,910 | 4,523 / 719,538,910 |
| Warm prepareLaunch | 3.767 s | 1.720 s | 2,017 / 74,887,847 | 0 / 0 |
| Owner verifyPackageDirectory | 1.712 s | 0.510 s | 2,023 / 74,955,691 | 0 / 0 |
| Retain private base after simulated Steam build change | 3.918 s | 1.787 s | 2,259 / 359,986,215 | 0 / 0 |

Only the Steam build ID argument was changed in the last row; the installed Steam app was never modified. Detailed evidence: `baseline-timings.json`, `final-timings.json`, per-stage hash traces. The original warm path spent time hashing every installed support target, followed by another full package hash in the owner entry. The changed-Steam path also hashed the entire private base.

Final native test uses the normal source `main.js --tikmng-market-owner` entry through `launchMarket`, a real GameLaunchSession, real Electron owner and real Unity executable, with separate AppData and no LIVE account. `native-launch.cjs native-final` completed twice and the owned process trees were closed by their sessions.

| Native milestone, from launch request | Fresh copy | Warm copy |
| --- | ---: | ---: |
| Preparation complete | 6.578 s | 2.026 s |
| Owner spawned | 6.596 s | 2.032 s |
| First fresh owner heartbeat (Unity PID present) | 9.434 s | 4.218 s |
| First fresh native ready state/diagnostics | 19.712 s | 9.451 s |
| Launcher readiness accepted | 19.966 s | 9.698 s |

Native state was `ready:true`, `phase:title`, `panelOpen:false`, `actionsBlocked:false`. Both launches made zero ensureLive calls. The isolated custom `tikmng-actions-v1.json` stayed byte-identical. These are startup/idle checks, not a real LIVE event-delivery or gameplay-cycle test. A permanent hang was not reproduced on this machine. Remaining measured delay is in owner/Unity initialization; it is not evidence of an unresolved hash loop. Exact timelines and native snapshots: `native-final-timings.json`, `native-final-{cold,warm}-{state,diagnostics}.json`. Cleanup inventory: `owned-process-cleanup.json`.

## Fix and preserved checks

- Store installed support-target NTFS identities inside the existing HMAC-authenticated receipt. Bind them to the exact support index; legacy receipts hash targets once before gaining the new cache.
- The owner package check reads the existing complete receipt/key without creating a key. Only matching authenticated index + NTFS identity skips bytes. Archive/install verification still hashes every file and still rejects mutable/unlisted entries.
- For changed Steam builds, adapt the hash callback in market-package only: the shared verifier retains its size and before/after metadata checks; authenticated unchanged private targets reuse the known indexed hash, changed targets are content-hashed. The shared helper is untouched.
- Stage support installation in drained batches of at most eight. First-install SHA-256 checks remain: identical hash count/bytes before and after. Failed/cancelled work cannot mark preparation complete.
- Expose package/base/support/owner progress and throttle repeated UI messages. Save paths, LIVE ownership, event normalization and replay handling are unchanged.

## Targeted validation

Exit 0, 20 tests / 20 passed:

`node --test tests/market-startup-cache.test.cjs tests/market-readiness.test.cjs tests/market-native-proof.test.cjs`

Exit 0, 4 tests / 4 passed (TIKMNG_MARKET_OWNER pointed read-only to the workspace's real distribution/owner.cjs):

`node --test tests/market-package.test.cjs`

New coverage includes warm cache hits, original archive hashing, same-size modifications with restored mtime, missing key, forged HMAC, legacy receipt migration, package-index changes, unknown fresh Steam builds, changed private native/window files, same-build Steam corruption, unlisted files, hardlinks, aborted support preparation/retry, and preserved settings/actions. Existing fresh/stale owner/error and native proof tests pass. Syntax checks pass for both changed source files.

Full release gate is intentionally left to Main per the assigned scope. No source outside the two listed paths needs to be carried over. No main.js or shared-helper recommendation is required for this fix.


## Follow-up scope
User subsequently authorized distribution/owner.cjs and owner-specific tests for connection/event-delivery fixes. The startup timings above predate that owner change. The real active Market marker was read only: complete=true, signed receipt present, 242 base receipts, no new supportTargets (legacy receipt). No incomplete-marker failure was reproduced for Market.

## Final owner handoff to Main

Owner scope COMPLETE. Additional changed paths in the workspace:

- `apps/last-call-market/distribution/owner.cjs`
- `apps/last-call-market/tests/owner-live-check.cjs` (new)

The live .1.2 package and real AppData settings were never written. Main needs a new **Korku Seansı mod 0.1.3** containing this owner, with its manifest owner size/SHA updated through the existing packager. No native mod DLL or native compatibility pin changed. Launcher 8.0.14 should carry the D-copy market-package.cjs cache/progress patch separately. No package/publication was performed here.

Final owner: **13,763 bytes**, SHA-256 `ce573e700a9eec3d48e514047be757e3c3277e2a531a90055aefc58c0302824e`.

The early-event bug is reproduced with a real loopback shared HTTP/SSE client and the real bridge: the original adapter produces **0 commands** for a gift sent before the `/connect` response; the owner adapter produces **1**. It reuses the existing shared HTTP client, live-session retry logic, normalizer, profile readers and durable queue. No independent SDK LIVE connection is created. Initial events are released only after the session verifies its room AND the current Unity launch has a fresh ready state with a known action epoch. This also prevents a new startup gift from becoming unknown legacy epoch-zero backlog.

Transient LIVE retry status is included in the heartbeat's connection status and no longer misreported as a fatal startup error. Durable bridge errors remain visible. Heartbeat writes and bridge tick error-reporting writes are bounded by owner catches, preventing an uncaught timer exception from killing the helper and its unsaved queue. Failed setup/owner closure closes only its spawned child.

Exit **0**, **67/67 passed**, no skips:

`node --test apps/last-call-market/tests/owner-live-check.cjs apps/last-call-market/tests/bridge-check.cjs apps/last-call-market/tests/storage-check.cjs`

Log: `owner-regression.log`. Of these, 12 are new owner/actual-shared-adapter checks. They cover early connection gifts, delayed Unity startup epoch, replay vs distinct gifts, cumulative combo growth/end/stale packets, automatic transport reconnect, owner restart with persisted queue and unchanged enqueue epoch, pending-journal ENOSPC, dispatch/inbox EIO ambiguity, terminal cancelled receipt vs new-epoch gift, transient LIVE errors, heartbeat ENOSPC and status EPERM while reporting another error. Every owner fixture checks the original bindings byte-for-byte at teardown. Unity receipts are simulated in the loopback tests; they are not new native-effect or real-LIVE claims.

Final real-native validation used an isolated **0.1.3 fixture** with the changed owner, valid updated manifest SHA/size, the unchanged real mod DLL and the normal source main.js owner entry. `owner-final-timings.json` and `owner-native.log`: cold **19.414 s**, warm **9.716 s** to title/ready; warm prepare **1.771 s**. Both custom saved-action files stayed byte-identical, zero ensureLive calls, and the owned process trees closed. This confirms the owner fix does not block offline startup. Syntax checks pass. Full game/root gates and release packaging belong to Main.

Remaining explicit limit: a disk failure after the existing bridge has committed dispatch intent but before it writes the native inbox is deliberately ambiguous. It reports `Native command disappeared without a receipt`, preserves pending history and refuses unsafe replay. This is NOT a cancelled round, successful delivery or a fixed loss-recovery case. Changing that commit protocol requires bridge ownership and is outside this patch; no bridge files were changed. The short pre-normalization startup buffer is bounded to 128 events and process-local; the existing normalized accepted-action queue remains the durable source of truth. Reconnect tests prove persistence for accepted commands, not recovery of packets never delivered by the upstream shared owner.
