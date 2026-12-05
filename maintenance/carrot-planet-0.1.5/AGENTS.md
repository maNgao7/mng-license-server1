# Carrot Planet private preview contract

Workspace AGENTS.md applies. This is a private mod of the user's original Carrot
Planet Demo. Preserve native gameplay, physics, terrain, tools and audio. Never
publicly distribute Steam binaries, game data, saves or credentials.

- Original `D:/SteamLibrary/steamapps/common/Carrot Planet Demo` is read-only.
  Stage only into the existing owned copy at
  `outputs/carrot-planet-preview-0.1.0/game`. Never kill user processes.
- Product controls are native in-game B only. `desktop.cjs` is the headless
  single owner of LIVE; no external BrowserWindow. Standalone preview connects
  explicitly. The user's 3 December instruction authorizes automatic connection
  when TikMnG Launcher supplies its selected account and shared LIVE owner.
  Preserve its exact-executable-path single-game check.
- Prepare only a closed preview and closed matching headless launcher.
  `prepare-preview.ps1` stages runtime, assets and the headless launcher, compiles
  every root C# source, checks hashes and creates the desktop shortcut.
  `launch-preview.ps1` verifies the installed build and runtime before starting
  Electron hidden. Only `-VerifyOnly` also requires the source snapshot to match.
  Preparation never starts the game; launch never auto-installs. Main owns final
  execution and native QA.
- Current native offsets require GameAssembly SHA-256
  `222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7`
  and metadata SHA-256
  `d1b4423d3349b826ea9c9501bd5204417e239ad3f29b9869bb16259478b82879`.
  Steam app 5533940 build 27155743 was separately inspected on 5 December.
  Previous build 27127388 remains documented in TECHNICAL-NOTES. Keep old-build fallbacks scoped by verified native
  signatures; never apply old offsets to an unknown build.
  This build's GC handles are pointer-sized UIntPtr, not uint.
- Build 27155743 removes Plot.RegrowAt and returns Ice to offset312 while
  Health stays176 and IceMask320. Do not infer that layout from QueryRadius
  arity alone. PulledAt is a native harvest timestamp, not RegrowAt's replacement.
  This is an opening compatibility hotfix; preserve existing mod behavior.
- Current save schema is `million-v3-r140-dense`. Align launcher, Bootstrap and
  NativeUi roots with WorldSetup.StorageSchema. Require successful private-root
  setup before work. No silent migration/replay into an old planet.
- One million is a real-slot invariant, not a UI override. Audit native
  planted/grown/missing totals, resident/compact HP, lazy installation,
  save/reopen and clean round. Preserve native HP/Void/Health semantics.
- WorkJournal is pure C# storage with bounded versioned DTOs, receipts, FIFO
  jobs, active command IDs/presentation and remainders. GameControl/GameCheckpoint
  own native actions and checkpoint matching. Native save and journal are
  separate commits. Invalid/mismatched checkpoints fail closed without automatic
  replay or destructive evidence replacement.
- Other editors work here. Change only assigned files. Run narrow meaningful
  regressions; do not repeat unchanged passing gates. Final acceptance requires
  `tests/release-gate.ps1` and real opening/wait/start/harvest/finish/clean-round,
  save/reopen, presentation and real LIVE checks. Report unverified work honestly.

See TECHNICAL-NOTES.md for commands, paths, evidence and remaining validation.
