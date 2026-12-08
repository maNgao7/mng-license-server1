# Native widget browser fixtures

These synthetic files contain no real user portraits, accounts or gift assets.
The PNGs are solid colors generated locally with the existing sharp 0.35.5:
32×32 red (initial portrait), 128×128 green (portrait upgrade), and 24×24 yellow
(gift icon). `background.mp4` is a silent 1-second 64×64 H.264/yuv420p color clip
generated with the existing FFmpeg. No network or added dependency is needed.

Run from `maintenance/launcher-7.0.40` in PowerShell using existing installations:

```powershell
$env:PLAYWRIGHT_MODULE = 'C:\Users\User\AppData\Local\npm-cache\_npx\e41f203b7505f1fb\node_modules\playwright'
$env:BROWSER_EXECUTABLE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node --test --test-concurrency=1 --test-reporter=spec tests/native-game-widget.browser.cjs
```

Both module/browser paths can be overridden. `MNG_NATIVE_WIDGET_ARTIFACTS` changes
the output directory (default `tests/artifacts/native-game-widget`). Screenshots,
request logs, decoded image dimensions, cleanup counters and source hashes are
recorded in `results.json`. A source change during a run fails the final check.

The harness uses the actual game-widget host, native HTML generator, change
service and browser patch transport with real local HTTP and WebSocket servers.
Its small mount adapter strips `/overlays/<43-character-token>` before calling
the host, as the relay does. This verifies prefix handling in the native document;
it does not replace a production-relay, installed-Electron or live-stream test.
The normal release gate selects `*.test.cjs`; run this `.browser.cjs` separately.
Every test closes browser contexts, host feeds, long polls and fixture servers.
