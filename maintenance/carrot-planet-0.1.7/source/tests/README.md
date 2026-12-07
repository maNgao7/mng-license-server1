From the workspace root, the main task can run the offline gate after its changes settle:

In-place automatic round update: countdown **75**, real WorldSetup/RoundFinish
with unmanaged fake native plot arrays **688**, and real compiled GameControl
queue/receipt preservation **11** checks passed (**774 total**), compiler/harness
exits **0/0**. Evidence is under `qa/round-refill/`. Refill tests start with a
gift-expanded 1,010,000-cell mask, budget selection/planning/FillPlot/audit per
Tick, require exactly 1,000,000 real full-HP cells and native counters, and reject
insufficient legal slots or bad native health. Pending planting at the deadline
cancels; repeated ticks cannot repeat WIN. Native pending/soil deltas are cleared
before final SaveNow. Checkpoint writes bracket reset without claiming a clean
journal until normal close. Actual GameControl queue/remainder/presentation and
receipt snapshots survive completion byte-for-byte. Wins are session counters.

Runtime files are frozen for Main's native QA. Requested NativeSectorCleanup.Tick
integration follows Work and precedes FinishRoundTick; sectorAutoCollected,
sectorAutoCompleted and demo/round state fields are exposed in state.json.
After Main supplied NativeSectorCleanup.cs, the final all-source Framework
compile passed, exit **0**, with 172 references and stable source hashes.
The earlier queue harness is unchanged; its simulation path does not call sector
cleanup. Bootstrap/NativeHubBrand/NativeRoundMode/NativeExit
and checkpoint-exit files were not edited by this implementation. Main owns
real million harvest, plant-at-zero cancellation, WIN/refill, native visuals,
wallet/tool retention and close/reopen acceptance.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File apps/carrot-planet/tests/release-gate.ps1
```

The gate uses the existing Windows Framework compiler, existing preview runtime DLLs and `../build.ps1`. All compiled artifacts and logs go under `outputs/carrot-planet-preview-0.1.0/qa/rules*`; the preview game's DLL is untouched. It never launches or stops the game, automates UI or opens a LIVE connection. No SDK or package installation is needed.

`test.cs` compiles with the real `ModRules.cs`: the exact five-tool set 0 Paws, 1 Fork, 2 Vacuum, 3 Launcher, 4 Strike; progression in both directions and endpoint saturation; step/direction extremes around the four-step cap; retired Flamer/9 fallback from Launcher/3; other excluded/unknown IDs falling back from Paws/0; all auto-sell guards; and exact count-based credit. Repeated cases share tables. Current counts are 11 sequence/set, 19 clamp/direction, 37 excluded/retired/unknown-tool, 40 auto-sell and 52 credit assertions (159 total); the harness prints executed counts.

Earlier narrow verification on 2026-12-03, before sprint x1.55 and the direct exit-callback checkpoint change, used the installed Framework csc with **absolute source paths**: rules **159**, movement **118**, field cleanup **19**, checkpoint `changed_locked` **13** checks, all with **0 failures** and compiler/harness exits **0/0**. Rules, movement and cleanup logs, executables and source-hash reports are under `outputs/carrot-planet-preview-0.1.0/qa/narrow-regressions/`; locked-file evidence is under `qa/checkpoint-exit/changed_locked.log`. `qa/narrow-regressions/results.json` records that earlier combined result and its source hashes. The existing `rules-four-tools-tests.exe` is historical generated output; current runs write binaries under QA only.

Follow-up narrow verification on the same date: sprint x1.55 movement **118**, pure round countdown **64**, and exit modes `exit` **22**, `pending_exit` **22**, `capture_error_exit` **12**, `veto` **9** checks (**247 total**), all with **0 failures**, compiler/harness exits **0/0**, and checkpoint runner exit **0**. Current logs, source hashes and results are under `qa/sprint-countdown-exit/`. Sources stayed unchanged during each check. The full gate, rules, field cleanup, bridge/economy suites, other checkpoint modes and other new native-file tests were not rerun.

Latest `native-v2` fingerprint verification: **112 real C# checks** on .NET **6.0.36**, with **172 existing managed references** from `qa/native-game/dotnet`, plus **137 Framework checkpoint seam checks** across twelve selected modes (**249 total**). Compiler/harness/runner exits are **0**. Evidence is under `qa/checkpoint-fingerprint/results.json` and `framework-seam-results.json`. No production files, original snapshots, game processes or native pointer bridges are changed or started. This is offline JSON/recovery evidence; Main still owns real final close/reopen QA.

`native-checkpoint-fingerprint-check.cjs` compiles the real `CheckpointFingerprint.cs` with `native-checkpoint-fingerprint-tests.cs`, using absolute source/reference paths, `/nostdlib`, installed Framework csc and a QA-only DLL/runtimeconfig. `/noconfig` is passed directly on the compiler command line. Installed `dotnet.exe` executes the actual C# `ForFile`/`RawHash`; JavaScript supplies orchestration and input-file SHA evidence, without mirroring canonicalization.

The complete native v9 `planet.json` and `.bak` have different raw SHA-256 values but both produce `native-v2:8fb24f2a8c8c7c9f78936d0aa5d02e1ac92e3fdb53c053930d7010b6e969d353`. Observed differences are root DayTime/PlaySeconds, Players[0].LastSeen and Capsules[0].Pos.x/y/z; Field, Bank, Harvested and Upgrades match. Each approved root/player/capsule volatile field is mutated separately on full JSON copies. Every observed other root/player/capsule field is tested for hash sensitivity, including Basket/BasketValue/IDs and capsule Count/Value/Shelf/Slot. Unknown fields, root `demoEditionContent`, wrong-scope lookalikes, nested Players/Capsules and second array elements remain protected. Object ordering/whitespace canonicalization, array order, malformed/missing required JSON, exclusive file locking and the missing-file sentinel are also checked. Temporary JSON copies are removed; the native snapshots remain byte-identical.

Run the real JSON regression from the workspace root:

```powershell
& 'C:/Program Files/nodejs/node.exe' apps/carrot-planet/tests/native-checkpoint-fingerprint-check.cjs
```

The Framework seam defines a test-only `CheckpointFingerprint` whose default `ForFile`/`RawHash` both return raw SHA for the earlier plaintext fixtures. Only the `restore_*` modes inject an opaque, distinct `native-v2` domain token; they do not implement JSON hashing. Recovery cases check matching domain and exact pre-Host legacy SHA acceptance, legacy acceptance even if Host changes bytes after Prepare, stale/mismatched SHA rejection, both inflight namespaces rejecting replay, and unchanged journal evidence. Selected modes were `normal`, `changed_locked`, `exit`, `pending_exit` and eight `restore_*` cases. Movement/countdown and unrelated passing suites were not repeated for this fingerprint update.

`native-movement-tests.cs` compiles with the real `NativeMovement.cs` **and** `CameraZoomRules.cs`. Its transport double models Mouse/scroll Vector2 reads, native Scroll ownership, distance and pitch. It covers local jump x1.16 and sprint x1.55 above native sprint (13.5 becomes 20.925; the scoped speed getter becomes 15.5), tests wheel sampling once per frame, modal/camera guards, Strike wheel persistence, and preserves native obstruction distance/FOV.

`round-countdown-tests.cs` compiles with the real pure `RoundCountdown.cs`. Table-driven sequences verify that only a ready, nonzero world with previously observed positive stock can start; empty stock starts at 10; whole/fractional second boundaries reach 0 after 10 seconds and stay there; planting cancels and restarts the full duration; and world changes/leave/re-entry clear both arming and elapsed time. Supplied timestamps make this deterministic without sleeping.

`native-field-cleanup-tests.cs` models `ShrineLook.Use` and `_root` as distinct components with their own GameObjects. It checks both are hidden, the ShrineLook owner stays active, missing references/null entries are tolerated, and ContentView/hub roots remain protected.

`checkpoint-exit-tests.cs` adds `changed_locked`: after Prepare/Enter it changes the fake native planet bytes, holds that file with `FileShare.None`, verifies reads are denied, then calls `GameCheckpoint.Changed(true)`. Work remains unblocked and the journal preserves the remainder under exactly `inflight:<preparedHash>`, without requesting a native save or granting a clean checkpoint. Fixtures are created beside the QA executable and removed in `finally`. Run only that new mode from the workspace root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File apps/carrot-planet/tests/checkpoint-exit-check.ps1 -Modes changed_locked
```

Exit tests provide a fake `NativeHelpers.CleanupBeforeQuit(world)` and check cleanup precedes checkpoint capture. `Wants` must capture/finish the checkpoint directly, with zero `Session.Quit` requests; the fake rejects that former recursive path. `pending_exit` emulates a Shutdown/leave checkpoint already pending before the application callback, checking no repeated cleanup/save and no exit before commitment. Error/veto paths remain covered. `Bootstrap`'s zero-argument `Session.Shutdown` hook was observed in source only; its native pointer/ABI bridge was not run.

Without `-Modes`, the checkpoint runner retains its existing full mode list plus `changed_locked`, `pending_exit` and eight `restore_*` cases for final acceptance. These checks use offline native/storage doubles; they do not exercise real native IO or IL2CPP hooks.

If Node exists, `bridge-check.cjs` checks bridge syntax and pure binding validation, event replay/combo deltas, historical/synthetic filtering, unassigned receipts and fail-closed capacity. Installed ast-grep adds a static comparison between supported bridge actions and parsed native action comparisons. This establishes routing vocabulary only, not native method behavior. Missing optional tools are recorded as skips.

`rules-results.json` records individual process exit codes and production source hashes; the gate fails if those sources change while checks run. Native ABI/hooks, actual auto-selling/tool selection, full game flow and real LIVE delivery/presentation still need separate validation. Known runtime review findings are recorded in `qa/rules-review.md`.

Handoff: production files are still changing. The previous full-gate evidence belongs to its saved source hashes and the earlier six-tool contract. The main task owns the final gate after runtime/UI fixes settle; the test updates above run only their named narrow harnesses. Early receipt consumption, dropped pending work on field changes and helper quantities remain outside these checks. Pure fallback and transport doubles do not verify native tool selection, modal/cursor hooks, real quit/save/reopen or the B root layer. Production CheckpointFingerprint/GameCheckpoint/NativeExit and other runtime files were not edited by these test updates. NativeHelpers implementation, profile presentation and real LIVE still lack independent verification here.
