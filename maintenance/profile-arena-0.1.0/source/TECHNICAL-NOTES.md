# Profil Arenası · local preview 0.1.0

Separate score duel derived from the proven Post VS and Profile Tournament modules. On 25 December the user explicitly authorized GitHub/TikMnG publication plus a self-contained shareable Windows ZIP. Render deployment remains with the user.

## Current behavior

- Chat 1 adds one point left; chat 2 adds one point right, using the existing accepted-vote rules. Selected gifts add their coin value, or the host's configured points per genuinely new item. Combined totals start at zero, determine the percentages, and choose the winner at the configured deadline. No health or shields.
- One continuous enlarged percentage band combines votes and gifts; large totals and percentages show on the same band. No point, gift-name or 'or' text. The former title, slogan, sidebar panels, logo and queue footer are hidden/removed. Central VS is visible between the portraits. Rose top-left and TikTok top-right are fixed decorative PNGs, embedded in the approved broadcast document.
- Timer supports seconds/minutes, pause/resume and reset. Anonymous profile motion and a short star/ring impact respond only to accepted chat votes. Gifts update the bar without a profile impact cue or sender-to-contestant match. Winner presentation has light rays; winner remains selected for the next opponent.
- Joining and both contestant selections are manual. Chatting KATIL never joins or selects anyone; queue/random starts are rejected. Large picker: current participants, previous participants, gift senders, writers; manual username; selected-photo preview. Every observed chat, including 1/2 and a single character, feeds the stable writer list. Portrait work is asynchronous and never blocks scoring.
- New broadcast room resets session donor data; a network reconnect to the same room preserves it. Sender identity stays out of the profiles-only projection.
- Separate profiles, combined bar and winners views keep the established approved widget route. Winners and donor image URLs are scoped through the relay asset paths. The approved document now waits for DOMContentLoaded before mounting its inline bundled script; this fixes the blank remote widget that was not reproduced by the local deferred-module page.
- Local combined preview opens with the legitimate admin key, independently of relay readiness. 'Animasyonları dene' opens an explicitly labelled local simulation with start, left/right vote and winner buttons. It never subscribes to LIVE/state endpoints or writes profiles, gifts, scores or records. The Electron window allowlist explicitly accepts these narrow local URLs.

## HD and LIVE

Reuses tools/desktop-portraits.cjs, launcher-portraits.cjs and the established LIVE owner/normalizer. Ready small photos remain visible while actual HD loads. HD is based on the loaded file's short side, at least 512px. The selected/next-pair queue retains its dedicated capacity. Priority is read dynamically during a multi-candidate download so promotion from background to a selected player is honored.

The local HD suite passed 9 fixture checks including priority, photo identity races and byte-exact handoff. The requested real @tenhaa.34 session connected after an initial transient WebSocket 415 retry. A file measurement found 13 selected cache portraits all with real short sides at least 512px (12 acquired in this test session, one pre-existing); the separate SD files were retained small versions, not 21 additional users. Evidence: D:/TikMnG-ProfileArena-Preview/live-hd-tenhaa34.json. This does not establish that TikTok supplies HD for every account or reveal silent viewers. Additional live-widget evidence is recorded separately; actual gift receipt is not claimed when the observation window has no gift.

## Desktop preview

- Shortcut: C:/Users/User/Desktop/Profil Arenası.lnk.
- Runtime: D:/TikMnG-ProfileArena-0.1.0-preview/desktop-runtime/ProfilArenasi.exe.
- Private data: D:/TikMnG-ProfileArena-0.1.0-preview/user-data.
- Port 44235; separate profile-arena desktop session and overlay namespace.
- This local development preview loads this workspace's source. Engine files reuse existing local Electron files through hard links; locales and existing node modules remain local dependencies. It is not a self-contained customer distribution package. Prepare a full verified package only when publishing is requested.
- Existing license/signing/relay access is reused unchanged. No license mechanism was removed.

## Shareable Windows package and final presentation

`tools/package-windows.mjs` prepares the complete Electron runtime, production modules, static gifts and source in one Windows x64 folder. Directory junctions and hard links are copied as actual bytes. `resources/app/tools/portable-entry.cjs` loads only packaged code and stores each recipient's settings in `%LOCALAPPDATA%/TikMnG/ProfileArena`. Preview data, portrait caches, activation files and Chromium sessions are excluded. Recipients use their own valid TikMnG activation; no sender credentials are shipped.

The winner remains on the same side until defeated. A tie retains the incumbent and series; replacement/removal resets that side. Final UI direction: centered bottom nickname plate with no @handle, one larger yellow series badge at lower-left, flame inside the badge only, and a short WIN presentation before the updated series appears. Frame-edge flames were rejected and removed. The single combined bar has restrained fluid highlights. The former queue section is hidden from the manual selection flow; the winners panel is compact with larger portraits.

Live evidence at `D:/TikMnG-ProfileArena-Preview/live-hd-tenhaa34-20261225.json` is a later snapshot: 51 observed profiles, 47 portrait files measured, 43 with short edge at least 512px, four retrieval/measurement failures. This is distinct from the earlier 13-file cache snapshot. It does not establish HD for every account. Two real gift events were observed while the round remained idle, so this is receipt evidence, not a completed real-gift scoring round.

The portable QA opens the actual packaged EXE with a fresh data directory, checks the local approved document and combined preview/rehearsal, and can check the three real HTTPS widget views with `ARENA_VERIFY_HTTPS=1`. QA data and reports remain outside the distributed directory.

## Verification

Run tests/release-gate.ps1 or select targets with workspace tools/run-targeted-checks.ps1: arena-engine, arena-hd, arena-manual-selection, arena-preview, arena-browser. Current gate has 32 checks. Browser coverage includes opening both real preview and isolated rehearsal windows, all four rehearsal actions, unchanged real state, large joined bar, fixed corner gifts, central VS, and the actual bundled approved profile/bar documents. Browser automation uses existing Chrome/Playwright. Evidence lives in D:/TikMnG-ProfileArena-Preview; desktop ready/capture records live in the private data/runtime QA directory. Fixtures and synthetic tests remain separate from actual desktop user data.
