# Teke Tek Profil 0.5.10 test report

2026-12-01, Windows / existing Node and Chrome / existing Playwright. Command: `./tests/release-gate.ps1`. Exit code 0. Result: 43 tests, 43 pass, 0 failures, skips or cancellations; 16963.5666 ms. Exact output: tests/release-gate-0.5.10.log.

New regression evidence:

1. tests/portrait-start.test.mjs adds identity-only selected-owner refresh before and during a round: known portrait and nickname survive pending cache, foreign identity is rejected, ready cache upgrades, and JSON snapshot retains both players. Existing normal Start, pending cache and participant eviction cases still pass. The unchanged 0.5.9 baseline was read-only reproduced losing the selected portrait to v=0 and nickname to username.
2. tests/fps-layout.test.mjs uses actual control page portrait selectors/chat tab and Start button. It waits for the selected opponent to reach the control before entering the duration, avoiding a stale selection response overwriting the duration field. It verifies idle before manual Start, a ten-second running round, decoded synthetic bytes in both portrait elements, JSON identities/URLs, duplicate/foreign-room gift suppression, and centered single username/FPS rows at 1280x720, 960x250, 390x780 and 320x180. It waits for actual timer completion then resets to idle, zero scores and an empty loser slot. Normal winner retention is preserved.
3. Relay-shaped renderer mode localPortraits:false: HTTP 503 recovers on retry 1; permanent failure makes exactly five requests (initial + four retries) and no more after another 30 seconds of virtual browser time. The identity text/fallback remains; changing identity/source cancels the previous retry. Decoded fixture image visibility is checked through naturalWidth and hidden state, not assumed from a 200 response.

Restored existing full candidate suite from outputs/profile-duel-candidate-0.5.9/tests/*.test.mjs; maintenance/0.5.9 had retained only portrait-start.test.mjs. The copied suites' fixture paths now point at their original workspace fixtures. Broadcast assertions now exclude deliberately hidden nickname nodes, target the nickname node separately from the new numeric strong node, and expect the empty-slot prompt in the visible username row. First full gate caught that intentional empty-caption expectation change (42/43); after correcting it the full gate passed. No runtime errors were hidden by those assertion updates.

Screenshot evidence (all generated locally in this version):

- tests/artifacts/fps-control-running.png — actual launcher-mode control and embedded game widget.
- tests/artifacts/fps-widget-1280x720.png
- tests/artifacts/fps-widget-960x250.png
- tests/artifacts/fps-widget-390x780.png
- tests/artifacts/fps-widget-320x180.png

The 960x250 and 320x180 screenshots were opened and visually checked: centered compact pair, username left, modest score and clear FPS right beneath each portrait. Rose icons stand in for image bytes in the new test; they are not claimed as real loaded profile photos. Existing broadcast tests additionally capture real timer completion and victory states at multiple sizes/motion preferences, preserving gift rules, picker use, duration units and winner semantics. This is browser/local synthetic evidence only. Real live portrait download, persistence across launcher restart and distributed host/HTTPS/OBS widget delivery were not tested in this work. No native Electron pass is claimed.

All test-created browser contexts and listeners close in cleanup; no test profile was written to a real live session. No new dependency, commit, installer or archive.
