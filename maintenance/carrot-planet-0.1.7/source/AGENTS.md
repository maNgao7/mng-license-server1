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
  `af2e69b606b010724106c1b19f5b53c2f3e195ef781b1821bfab61a3a0c35050`
  and metadata SHA-256
  `a0ce0fdbba3bbcf7b9cacafc02142f7f3f915a8fb2f9d06dc008f37cdf6ce7a4`.
  Steam app 5533940 build 27208859 was separately inspected on 7 December.
  Builds 27175814 and 27155743 retain independently pinned hook tables.
  Build27208859 changes ten hook RVAs, adds ToolId.Hose=11 (not enabled by this
  compatibility fix), and changes NetCarry.ServerGiantPulled from three args
  to four with a golden flag. Preserve that flag on foreign-player forwarding.
  Build 27155743 retains its independently pinned hook table. Mixed pairs fail closed.
  Previous build 27127388 remains documented in TECHNICAL-NOTES. Keep old-build fallbacks scoped by verified native
  signatures; never apply old offsets to an unknown build.
  This build's GC handles are pointer-sized UIntPtr, not uint.
- Build 27155743 removes Plot.RegrowAt and returns Ice to offset312 while
  Health stays176 and IceMask320. Do not infer that layout from QueryRadius
  arity alone. PulledAt is a native harvest timestamp, not RegrowAt's replacement.
  This is an opening compatibility hotfix; preserve existing mod behavior.
- Build 27175814 keeps that crop layout, but changes ten hook RVAs and replaces
  ContentView._comet/_cometRock with _comets. Hide its actual Crater/Rock values
  through bounded ICollection.CopyTo; never infer a generic Entry memory stride.
- LIVE connected requires a real room ID and SDK room-status verification.
  A live IPC heartbeat alone is not proof that the account is broadcasting.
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
