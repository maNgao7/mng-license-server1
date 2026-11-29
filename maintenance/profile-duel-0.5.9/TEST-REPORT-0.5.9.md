# Teke Tek Profil 0.5.9 candidate — local QA

Date: 29 November 2026. Local/synthetic validation is separated from a later user-authorized live observation through the existing @jezzy.pubg shared owner. No additional TikTok connection was opened.

Run from this candidate root:

| Check | Command | Result |
| --- | --- | --- |
| Syntax first | `node --check <file>` for all 21 original src/web/test JavaScript modules, then new/changed modules and QA helpers | Passed; syntax only |
| Reproduction | `node --test tests/portrait-start.test.mjs` before changing the adapter | 0/3 passed, all failed on erased portrait URLs; `qa/portrait-before.log` |
| Narrow regression | `node --test tests/portrait-start.test.mjs` after changing the adapter | 3/3 passed; `qa/portrait-after.log` |
| Complete release gate | `powershell -NoProfile -ExecutionPolicy Bypass -File tests/release-gate.ps1` | Exit 0, 40/40 passed, no failures/skips; `qa/release-gate.log` |
| Native baseline reproduction | `rtk test node qa/portrait-pipeline.mjs --baseline` | Exit 0, reproduced missing portraits on stable 0.5.8 through the real Start button |
| Native + widget + relay | `rtk test node qa/portrait-pipeline.mjs` | Exit 0, candidate passed; `qa/portrait-pipeline-result.json` |
| Candidate package | `D:/TikMnG-GitHub-Araclari/gdtoolkit-runtime-4.5.0/Scripts/python.exe qa/package-candidate.py` | Exit 0; 23-file allowlist, stable-source preservation, metadata, ZIP integrity and extracted syntax passed; `qa/package-validation.json` |
| Extracted package smoke | `node qa/package-smoke.mjs` | Exit 0; actual packaged control/widget HTTP opening and empty idle state passed |
| Live shared-owner portraits | `rtk test node qa/portrait-live.mjs` | Exit 0; real portraits in native + local widget before/after normal Start, ten-second finish and cleaned next round; `qa/portrait-live-result.json` |

The release gate ran on the final runtime adapter and all tests. Its npm banner still says 0.5.8 because the three metadata version strings were updated to 0.5.9 afterward; runtime/test files did not change after the gate. Native candidate QA subsequently ran with 0.5.9 metadata. The full gate was not unnecessarily repeated for a metadata-only edit.

Three added regressions verify identity-only profile setup while cache is pending, selected portraits surviving a null cache/participant-row eviction with ready-cache precedence, and the normal HTTP Start path preserving portraits/channel ownership/event deduplication across a reset.

The synthetic native QA harness starts the existing launcher entry in Electron, not just a manually mounted view. It uses the launcher 7.0.37 source's actual `widgetTikTokProfiliniOku` function in a VM with portrait observation and fan-club dependencies stubbed. Normalizer SHA-256: `46787bd3ecce5802fabc6d05cb986c7a35f491cf64b6ad068d1d95653ed39c6b`. The later live check reads the installed 7.0.39 application's existing owner through its already-running Fetih bridge; it does not modify or control that session.

Native flow: empty idle opening; two normalized chat participants; normal photo-picker selection; two decoded 64px PNG fixtures; normal Start; pause/resume; duplicate rose gift scoring once; delayed cache bytes fetched from a local HTTP server; both cached portraits in the unmodified host relay adapter; real ten-second timer completion; winner stays/loser clears; next round has zero scores and empty opponent; final winner removed. One shared subscription was observed. Non-local browser requests were blocked except portrait.test requests fulfilled with local HTTP fixture bytes. Both browser instances and fixture servers were closed afterward.

Visual evidence reviewed locally:

- `qa/baseline-native-missing.png`, `qa/baseline-widget-missing.png`: stable missing images after Start.
- `qa/native-running.png`, `qa/widget-running.png`: candidate selected portraits remain visible after Start.
- `qa/relay-running.png`: delayed cached portraits visible through the existing host overlay transport, with local relay-shaped paths.
- `qa/live-native-running.png`, `qa/live-widget-running.png`: actual live participant JPEG portraits (719x719 and 896x896) remain decoded after Start. Kept locally; not packaged or uploaded.

Live observation details: user explicitly authorized reusing `C:/Users/User/AppData/Roaming/mng-tiktok-game/fetih/live-bridge.json`. Its secrets were read only into child environment variables; never printed or persisted. The existing owner adapter issued only authenticated GET requests. `/state?after=0` never advances the owner's acknowledged cursor; no `/connect`, `/ack`, `/disconnect` or SDK call was made. One game subscription was observed. Final owner status remained connected. Received newly observed events: 11 like, 15 member, 2 follow, 5 chat, 1 gift; 30 observed participants, no transport faults. Real portrait bodies were 42,700 and 102,271 bytes, both valid JPEGs. The first two attempts failed in the QA selection/wait harness; no product changes were made for those failures. The corrected bounded harness passed.

Not established: deployed HTTPS/OBS widget delivery, direct CDN download behavior outside the existing owner, or configured live-gift scoring (a gift was received, but that is not proof of scoring). The shared downloader was not changed or proven faulty. The hosted overlay still requires the host to cache real portrait bytes. No publication, catalog update or server/Fetih edit was performed. All QA windows/services closed and the Profile Duel port 44181 was verified closed. Automatic approval review rejected removal of the isolated temporary Electron profile as `blocked by policy`; `qa/native-userdata` and `qa/live-userdata` remain as local QA cache folders and are excluded from the package.
