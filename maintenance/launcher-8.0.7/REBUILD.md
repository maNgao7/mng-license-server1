# Launcher 8.0.7 announcement fix

Prepared locally on 6 December 2026. Not committed, published, uploaded, installed, or deployed by this sidecar.

`source/` was copied from `maintenance/launcher-8.0.6/source`, including the announcement fix and its 14 tests. Main may restore the historical 8.0.6 announcement files: the independent 8.0.7 copies are complete. Package and root lock versions are 8.0.7. Build output is `D:/TikMnG-Orbit-Preview-20261206/launcher-8.0.7`.

Only the announcement runtime changes behavior. It selects one newest registration, suppresses older registrations persistently, honors old dismissals and never treats a package-version update as a new game. Explicit `addedAt` dates take precedence; the existing undated bundled registry uses newest-first registration order. No server, root version metadata, game catalog, game package, widget, native compatibility or renderer change was made.

## Existing dependencies and tooling

- Node used for build/tests: 24.20.0.
- Electron runtime: cached 31.7.7 win32 x64.
- Electron Builder: existing 24.13.3 at `D:/TikMnG-Forza-0.5.5/launcher/node_modules/electron-builder/cli.js`.
- `source/node_modules` is a junction to the approved `outputs/launcher-update-8.0.0/launcher/node_modules`; its existing junction chain resolves to `outputs/launcher-update-7.0.41/launcher/node_modules` in the main workspace.
- All 116 installed non-development lock records match their pinned versions. Tests use the existing fast-check 4.10.2 at `outputs/profile-duel-release-0.1.0/node_modules/fast-check/lib/cjs/fast-check.js` (and its existing pure-rand dependency). Neither development dependency was installed into the shared runtime.
- The final archive contains 112 matching dependency package versions. Four type-only package records are omitted exactly as in shipped 8.0.6. All 4,103 nonempty dependency files in that shipped archive are byte-identical. The reused debug directory additionally contributes five existing ancillary files: `Makefile`, `component.json`, `node.js`, `src/debug.js`, `src/inspector-log.js`; verification records their exact inventory. No dependency versions changed.
- No npm install, runtime duplication, native rebuild, signing identity lookup, or dependency upgrade was performed.

## Reproduce locally

Run from this candidate directory:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ./prepare-context.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ./build-candidate.ps1
```

The preparation script validates or recreates only this candidate's local junctions. Historical fixture contents under `source/.release-test-context/historical-carrot-8.0.4` remain ordinary archived files. Runtime/fixture junctions are ignored by the candidate's `.gitignore` and must not be archived.

The build wrapper runs the full gate, then executes this exact build command from `source/` with `CSC_IDENTITY_AUTO_DISCOVERY=false`:

```powershell
node D:/TikMnG-Forza-0.5.5/launcher/node_modules/electron-builder/cli.js --win nsis portable --x64 --publish never
```

Actual run: the gate was run separately and recorded successfully, then `build-candidate.ps1 -SkipGate` invoked that command. Packaging exited zero. The verifier initially needed Windows ASAR path normalization and explicit handling of existing type-only/ancillary dependency files; after correcting the verifier, the final command below passed. No runtime changes or full-gate rerun were needed after packaging.

```powershell
node ./verify-candidate.cjs
```

## Validation and handoff

- Full gate: **605 tests; 604 passed, 0 failed, 1 skipped**. The preserved optional extracted Carrot-package inventory test has no `TIKMNG_CARROT_TEST_PACKAGE` configured. This is not a new native gameplay acceptance claim.
- Copied announcement tests: all 14 pass, including persisted reloads, migration, date ordering/ties, version updates, backlog suppression and the normal workspace open/dismiss/refresh path.
- The two new release-preservation tests passed in the full gate. Every catalog, native compatibility record, main/preload entry point, widget and renderer file is byte-identical to 8.0.6.
- Actual app.asar module bytes match source. Executing the bundled module with the bundled registry produces only Havuç Gezegeni, then no further announcement after dismissal and reinitialization.
- Setup and Portable have Windows FileVersion/ProductVersion 8.0.7. Unpacked `TikMnG.exe` has FileVersion 8.0.7 and ProductVersion 8.0.7.0.
- `latest.yml` version, installer name and installer SHA-512 verified. The local installer/portable were built and inspected; they were not installed or launched for browser/UI acceptance by this sidecar. Main owns the on-screen preview.

Evidence:

- `verification/release-gate-raw.log` and `release-gate-result.json`: full gate, exit zero.
- `verification/electron-builder-raw.log` and `build-result.json`: exact builder command's output and exit zero.
- `verification/artifacts.json`: all artifact SHA-256/byte counts, packaged critical-file hashes, dependency checks and bundled announcement execution.
- `verification/executable-versions.json`: Windows executable version fields.
- `release-verification.json`: aggregate handoff status and complete app.asar hash.

Launch handoff: `D:/TikMnG-Orbit-Preview-20261206/launcher-8.0.7/win-unpacked/TikMnG.exe`. Main should use its isolated preview profile and own the UI acceptance. GitHub upload, root version metadata and Render remain outside this sidecar.
