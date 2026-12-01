# VS / Puanlama shared runtime 7.0.4

Owned scope: `maintenance/web-game-connections-7.0.40/**`. No launcher40/shared transport/portrait/relay files, installed games, Git commits or publication changed.

## Stable source copy

Source directory: `tiktok-vs/public/`.

Native templates: `widget-vs.html`, `widget-vs-winners.html`, `widget.html`, `widget-leaderboard.html`.
Helpers: `portrait-loader.js`, `script.js`, `style.css`. The game UI `index.html` loads `portrait-loader.js` before `script.js`.
The VS, Puanlama and leaderboard templates embed the exact same portrait loader, so copying their HTML preserves standalone operation. `tools/sync-portraits.mjs` synchronizes these inline copies.

Source changes: `server.js`, `gift-runtime.mjs`, the game UI and the three portrait-bearing native templates. New build/tests/helpers remain within this owned directory. Existing gift catalog, backgrounds, sounds and dependency runtime retained.

## Behavior and ownership

- Both sides have independent editors with the full bundled 905-gift catalog, saved aliases and newly observed gift support.
- ANY sender's configured gift awards its assigned side `unit coin value * count` FPS while a manually started VS round is running. Intermediate combos award zero; a final combo is accepted once. Stable event and combo-group receipts survive reconnects and round/list resets in this process. Existing slot collision handling retained.
- Mapped gifts are already credited and cannot be manually credited twice. Pre-start/unmapped credit behavior retained.
- Portraits load offscreen, retry at most five times per identity/source, retain the last decoded same-identity portrait, accept same-identity source/data-image upgrades and cancel obsolete loads. A missing/failed image response is uncached/retryable. Disk fallback is marked stale and retried. Leaderboard rows reuse their portrait element instead of restarting it on each poll.
- Late live portrait metadata upgrades selected VS/Puanlama identities without resetting scores. A late manual profile lookup uses `battle-profile`, guarded by identity, rather than reassigning the player.
- Puanlama vote balloon usernames and scores use DOM `textContent`; numeric scores are clamped to 0–10, and image error handlers are functions.
- The launcher remains the broadcast session owner. With `MNG_SHARED_LIVE_URL`, both views subscribe through `launcher-live-client.cjs`; no independent direct live connection was opened by these tests. The original standalone direct fallback is unchanged.
- Default local persistence remains `.gift-slots.json`, `.gift-catalog.json`, `.coin-data.json`, `.avatar-cache/` under the runtime root. `MNG_GAME_DATA_DIR` isolates test data. Profile metadata is bounded in process memory; decoded portraits retain the existing disk cache. No application userdata/fixture profile cache is included in the archive.

## Package

- `release/tiktok-vs-7.0.4-sharedruntime.zip`
- SHA-256 `1f4f66c5ebaa238ed9d3f49a40d183f42f1dc4dfc33f3352492e83809f6a32f4`
- 368655683 bytes, 7289 entries.
- `release/tiktok-vs-7.0.4-sharedruntime.manifest.json` includes every entry's hash/bytes and both game aliases (`vs`, `puanlama`). Internal `.tikmng-package.json` and `package.json` both identify version 7.0.4.
- ZIP CRC, extraction, archive hash/bytes, every extracted entry, HTML script parsing and all 905 catalog image files passed. Build uses the restored source/dependency runtime provided in the task; the original v7.0.26 release ZIP was not downloaded or independently reverified during this continuation.

## Validation and limits

7 package/unit tests passed. Earlier real-server/browser coverage passed (6/6 combined tests before the last requested balloon/leaderboard refinements). The expanded final browser check currently reruns against the extracted package through `tiktok-vs/tests/release-gate.ps1`; latest results are in `tiktok-vs/tests/final-release-gate.log`.

The expanded check uses the actual Node server, Chrome, normal UI start/selection and an isolated local authenticated SSE bridge. It covers independent editors, both-side third-party gifts, 5-coin normal/combo multipliers, duplicate/reconnect/manual-credit protection, source 503 retry and 32-to-128 portrait upgrades, Puanlama list/vote behavior and malicious balloon text. The added second VS winner-round assertion timed out on the first expanded run; its state diagnostics are being collected in the final run. Do not treat this pending gate as passed.

No real TikTok gifts, CDN/profile scrape, audible output, installed launcher or the main agent's hosted native transport were verified here. Remote profile lookup is disabled only in isolated tests (`MNG_PROFILE_LOOKUP=0`); actual supplied image URLs are fetched from the local fixture server. Synthetic browser/state data stays under temporary test directories and is cleaned on completion. Main owns native transport/effects adaptation and final native browser checks. No GitHub publication was performed.

## Main completion record

The final extracted-package gate completed with exit 0 (`tiktok-vs/tests/final-release-gate.log`). The earlier second-round fixture assertion was corrected in its isolated test driver; the final gate is passed, not pending. Main then copied all four final HTML templates into launcher 7.0.40, verified seven hosted browser cases including username/portrait upgrade/retry, and retained the actual game UI through the HTTP changes adapter. Genuine LIVE and production OBS delivery remain unverified.
