# Validation and handoff — 0.4.1

Final game gate after the selected 2/3/4 count correction: PASS, exit 0. `SkipNative` was not used.

The latest explicit requirement replaces the previous fixed-four widget behavior. Only the participant-count flow, responsive frame layout, affected regressions, generated bundles and release evidence changed in this correction.

```powershell
# Working directory: maintenance/profile-contest-0.4.1/source
pwsh -NoProfile -File tests/release-gate.ps1
```

The final run included host/widget builds, all mjs/cjs syntax checks, all existing unit regressions plus four new portrait pipeline tests, existing browser/widget regressions, the new portrait browser regression, and the existing native launcher lifecycle test. No native skip flag was used.

## Observed evidence

- `source/qa/portrait-browser-report.json`: PASS. Normal picker → selected slot → existing match and Top URLs; first 404 and 202 media responses recover without reselection. Server-side delayed ready bytes yield a fresh selected and Top snapshot. Blank updates and delayed upgrades retain decoded same-user images. Top reload does not increment wins. Permanent 202 stops after exactly six requests. Assigning another person into public `frame0` does not reuse the old person's photo. A local relay-shaped proxy verifies the game media alias and overlay base for the actual Top view. Browser page errors: none.
- `source/qa/update-browser-report.json`: PASS. Normal UI clicks 2→3→4 show exactly the selected number of frames in the actual widget and relay-shaped game media proxy. Each selected photo decodes; every selected count fits in one row at 1280×720, 640×800 and 400×800. Count reduction discards out-of-range profiles and expansion leaves them empty. FPS behavior and sizing, duplicate likes/gifts, persistent Top stability, Top +1/ranking/limit/remove/reset and audio ownership remain covered.
- `source/qa/native-update-report.json`: PASS. Actual launcher module and Electron window path, isolated offline fixture data: single resizable sandboxed window, open/wait/manual start, 10-second finish, exactly one automatic win, close/reopen persistence, clean empty idle round. No errors.
- `source/tests/portrait-pipeline.test.mjs`: 4/4 PASS. Normalized feed avatar URLs; delayed shared cache updates an unselected Top record and both projections; Top-only identity recovers after reload without another win; selected cache readiness resolves on tick without reselection; same-room reconnect, duplicate terminal gift and empty later profile payload preserve photo and win count; deleted Top record is not recreated; interim thumbnail bytes are accepted while manual uploads still require 512px.
- `artifacts/gate-result.json`: final executed gate command/result and evidence limits.
- `artifacts/package-verification.json`: PASS. ZIP CRC plus exact 1004 file paths/lengths/SHA-256, package root version and excluded QA/source/modules checked. All 978 baseline art/audio/vendor assets are unchanged.
- Screenshots inspected: `source/qa/portrait-widget.png` (default four-frame mode, correct Turkish text, original photo and compact FPS), `source/qa/selected-count-2-widget.png` and `source/qa/selected-count-4-proxy.png` (exact selected count and single-row fit), `source/qa/portrait-top.png`. Native lifecycle screenshots: `source/qa/native-update-winner.png`, `source/qa/native-update-reopened.png`.

An intermediate editing encoding issue was caught visually and reversed. The final browser regression explicitly asserts `Bir izleyici seç`, and the final inspected screenshot shows correct Turkish text. All final tests and package hashes were regenerated after the fix.

## Exact source delta against 0.4.0

All other copied source files are unchanged. `changed-files.json` contains both old/new hashes and `SOURCE-CHANGES.patch` contains the reviewable diff.

- `source/package.json`, `source/package-lock.json` — 0.4.1 version only; dependency pins unchanged.
- `source/lib/portrait-cache.mjs` — normalized avatarUrls and validated interim cached-photo import, with manual quality rules intact.
- `source/lib/room.mjs` — optional shared-cache reader, fresh selected/Top polling, Top-only identity recovery, blank-source retention, all-profile refresh into existing Top rows.
- `source/serve.cjs` — hook forwarding, game media document aliases and validated relay resource base.
- `source/dist/portrait-view.mjs` — new shared bounded decode retry/decoded-image handoff.
- `source/dist/view.mjs` — selected/winner photo handoff keyed by actual identity; broadcast uses exact selected 2/3/4 count even with empty frames.
- `source/dist/top-view.mjs` — same photo handoff for control/Top widget.
- `source/dist/widget.mjs`, `source/dist/media.mjs` — resource/event/audio URLs resolve against the game document base; fixed-four widget override removed.
- `source/dist/widget.html`, `source/dist/widget.css`, `source/dist/frames.css` — selected frame count drives the widget and responsive grid.
- `source/dist/core.mjs`, `source/tests/core.test.mjs` — shrink/restore discards out-of-range selections, expansion stays empty; no implicit start, existing reset/round locking preserved. Focused core tests: 26/26 PASS.
- `source/tests/update-browser.cjs` — normal control clicks 2→3→4, direct/proxy decoded portraits, exact counts and bounds, unchanged persistent Top and duplicate gift/like scoring.
- `source/tests/portrait-pipeline.test.mjs`, `source/tests/portrait-browser.cjs` — new regressions.
- `source/tests/native-update-driver.cjs` — fixture's launcher path adjusted for the deeper maintenance/source location only.
- `source/tests/release-gate.ps1` — includes new browser regression.
- `source/host.cjs`, `source/dist/widget-bundle.js` — generated final bundles.

Additional handoff files: `README.md`, `TEST-REPORT.md`, `assets-baseline.json` (unchanged copied baseline), `build-package.cjs`, `verify-package.py`, `changed-files.json`, `SOURCE-CHANGES.patch`, `package-contents.json`, `artifacts/gate-result.json`, `artifacts/package-verification.json`, `artifacts/profile-contest-0.4.1.zip`. Local evidence/data lives only under `source/qa`; the authorized existing node_modules is reused through a local junction and excluded from the ZIP.

## Package

Build from canonical repository root:

```powershell
node maintenance/profile-contest-0.4.1/build-package.cjs
python maintenance/profile-contest-0.4.1/verify-package.py
```

Artifact: `artifacts/profile-contest-0.4.1.zip`, 47,226,661 bytes.

SHA-256: `2f155574ed6a07c7492a257775ee01cb45370584adef546fa9f563d7ddeab892`.

## Remaining integration and limits

Main must pass `resolvePortrait: async username => ready ? {bytes: Buffer.from(cachedBytes), source: 'launcher-cache'} : null` to this game's `createHost`. The returned bytes are validated and copied to persistent game-owned media; dimensions need not be supplied. Pending/null must mean not ready, not deletion. This must reuse the main launcher's existing connection/cache and must not start another SDK session. The game rechecks selected/visible Top profiles after pending results, including existing HD images, and preserves manual photo overrides. Main retains ownership of selected cache observation, persistent association, shared endpoint/relay behavior and actual launcher wiring. Details and paths are in README.md.

No public HTTPS relay, real common-cache integration, real live profile/gift delivery or live reconnect was tested here. The relay-prefix test is local emulation; the feed/reconnect tests use SDK-shaped synthetic events. Native lifecycle uses isolated fixture data and actual launcher modules, not a user's live session. Image sharpness remains limited by the cached original; no fabricated detail is added.

No common files, previous release, installer or main catalog were changed. Other concurrent maintenance work was left alone. No commit, push or publication occurred. Browser/Electron windows, proxy and game hosts used by tests were closed; fixture participants remain only in isolated QA records and are absent from the runtime ZIP.
