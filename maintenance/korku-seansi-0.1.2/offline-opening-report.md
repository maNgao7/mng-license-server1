# Korku Seansı offline opening — integration handoff

Status: bridge/owner-only fix ready. NO Launcher main.js, market-package.cjs or other Launcher changes required. The separate Launcher 8.0.10 build can proceed.

## Exact cause and launch path

1. Launcher main.js Oyna -> launchMarket() in lib/market-package.cjs -> local shared LIVE server -> Electron --tikmng-market-owner -> packaged TikMnGLauncher/owner.cjs startRuntime(). launchMarket itself does not call ensureLive.
2. Published mod source distribution/owner.cjs unconditionally creates control/outbox/request-launch-<uuid>.json {action:"connect", account: username} when MARKET_LAUNCH_USERNAME is nonempty. Saved/selected account therefore becomes an unsolicited LIVE connection.
3. bridge/main.cjs controls() consumes that request -> shared/lib/live.cjs -> shared GameLiveClient -> Launcher local /connect -> existing Launcher ensureLive owner. No second SDK owner is needed or added.
4. A failed/offline connection publishes bridge.status.status=error. owner.cjs previously copied *any* such status into market-owner-ready.json.error. Launcher waitForReady() treats that as fatal: "Market bridge: TikTok yayınına bağlanılamadı..." and closes the launch even though Unity can open offline.

## Small integration

Take BOTH files from this isolated source into the new mod 0.1.2 staging source:

- source/distribution/owner.cjs -> distribution/owner.cjs (package: support/TikMnGLauncher/owner.cjs)
- source/bridge/main.cjs -> bridge/main.cjs (package: support/TikMnGLauncher/bridge/main.cjs)

owner.cjs no longer manufactures a connect request from the selected account. The account remains validated and available in the launch environment, without changing the saved account/actions. The bridge exposes its existing durable fault separately as fatalError. Owner readiness reports that fault only; LIVE errors remain visible/retryable in the in-game B/menu. Corrupt settings/storage/dispatch failures still fail visibly.

Do not replace either current source tree, overwrite old 0.1.1 package/version, change native compatibility pins or rebuild a Launcher for this fix. Package as a new mod 0.1.2 using the main release workflow, including new support file hashes/source digest. Native Steam build remains 27201904. No publication, Git operation or installer build was performed here.

## Verification so far

New regression source/tests/offline-opening.test.cjs: 6/6 passed, exit 0. Before the patch, 3/6 failed for the exact automatic-connect/readiness errors (verification/offline-before.log); after, 6/6 passed (verification/offline-after.log).

- Selected launch username + saved account with twelve published action rules: zero ensureLive calls, native launch boundary invoked once with -offline/-autohost, production waitForReady accepts the fixture readiness.
- Saved account with blank launch selection: same offline behavior.
- Explicit B control request against simulated offline and network failures: in-game connection error remains visible; owner readiness has no fatal error; a genuinely new explicit retry connects through the existing Launcher shared server once; replayed request IDs add zero connects; one active shared subscription.
- Corrupt saved settings remain untouched and visibly prevent startup. A later durable fault still reaches readiness and fails it.
- Byte preservation assertions cover the full twelve-rule settings document, saved account, audio selections/custom audio, score/progress and microphone/window records in isolated test fixtures.

These tests use the real owner/bridge/shared HTTP adapter and Launcher readiness code, with a simulated Unity process and simulated LIVE publisher. No real LIVE, cookies, passwords or actual user data were read. Native opening check and existing bridge/storage regression results will be appended separately.

## Write paths and ownership

All source changes, copied support modules, tests, logs and reports are under D:/TikMnG-Offline-Hotfix-20261207/market. The original published source and D:/TikMnG-Korku-Hotfix-20261207/source are read-only inputs. No writes to the separate launcher/source tree.

Automated fixture writes are under market/verification/offline-runtime-* and are removed by guarded cleanup. Runtime user data in production stays at MARKET_USER_DATA (normally %APPDATA%/TikMnG/LastCallMarket/v1); control/live-status.json and control/market-owner-ready.json remain in the private game directory. The patch adds no settings/preset/scoring write path.

Only distribution/owner.cjs and bridge/main.cjs are production changes. Shared normalizers, durable event IDs/receipts, gift rules, audio and scoring code are unchanged. Published defaults were copied only as a test fixture (12 rows; SHA256 7f3db5d953e2bb59cc03df305fa855dd0806f705c3943b2eec1721e6eb90eeb9); the actual user's twelve action records were never opened.
