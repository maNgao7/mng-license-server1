# HavuçGezegeni 0.1.0 / launcher 8.0.1

ZIP root contains `manifest.json`, `support/`, `licenses/`, `provenance/` and
optionally `README.md`. Do not wrap these in another directory.

```json
{
  "schemaVersion": 1,
  "type": "tikmng-carrot-support",
  "version": "0.1.0",
  "platform": "win32-x64",
  "steam": { "appId": "5533940", "buildId": "27127388" },
  "files": [],
  "baseFiles": []
}
```

Both arrays contain `{ "path": "forward/slash/path", "bytes": 123,
"sha256": "lowercase-64-hex" }` descriptors. `files` indexes EVERY shipped
file except `manifest.json` itself. `baseFiles` indexes original Steam files;
their bytes are NEVER included in the ZIP. The installer requires the installed
Steam manifest/build and hashes before copying them into its own `game/`.
Original Steam installation stays read-only. Unknown files and links fail closed.

`support/` is the desired overlay tree of the private game copy. Required files:

- `support/TikMnG.Carrot.dll`, `support/winhttp.dll`, `support/doorstop_config.ini`
- `support/BepInEx/core/dobby.dll`
- `support/dotnet/**`, including `coreclr.dll` and `System.Private.CoreLib.dll`
- Root support copies of `System.Text.Json.dll`, `System.Text.Encodings.Web.dll`,
  `System.Collections.dll`, `System.Linq.dll`, `System.Memory.dll`,
  `System.Runtime.CompilerServices.Unsafe.dll`
- `support/TikMnGAssets/gifts.json`, gift PNGs, audio and presentation assets
- `support/TikMnGLauncher/desktop.cjs` and the complete `bridge/lib` and
  `bridge/runtime` dependencies. Optional launcher package.json is accepted.
- Nonempty `licenses/**` and `provenance/**`, including exact runtime notices
  and our source snapshot. This requirement is not a legal license audit.

Doorstop must target `TikMnG.Carrot.dll` with the existing CoreCLR setup.
Do not ship our private preview in its entirety. In particular no Game.exe,
GameAssembly.dll, UnityPlayer.dll, Game_Data, Steam DLLs, saves, action settings,
control inbox/outbox, portraits, account files, logs or QA artifacts in `files`.

The base index must include `Game.exe`, `GameAssembly.dll`, `UnityPlayer.dll`,
`Game_Data/il2cpp_data/Metadata/global-metadata.dat` and the remaining original
files needed by the game. The installer strips `support/` while copying the
overlay. Headless desktop.cjs launches with the trusted launcher's Electron and
dependencies. No Electron/Node runtime or SDK needs duplication inside the ZIP.
The exact original root names `dstorage.dll`, `dstoragecore.dll` and
`FishNet.SDK.Id` are accepted in `baseFiles`; the last may be zero bytes. Do not
put them in `files`. Include them in the local source index when present.

`CARROT_GAME_ROOT` points to the prepared private copy. `CARROT_USER_DATA` stays
at `%APPDATA%/TikMnG/CarrotPlanet/million-v3-r140-dense`; saved actions (including
the user's 13 bindings), checkpoints and normal settings are never packaged,
reset or migrated. `CARROT_LAUNCH_USERNAME` and authenticated
`MNG_SHARED_LIVE_URL`/`MNG_SHARED_LIVE_TOKEN` reuse the launcher's existing owner.

Main owns native compatibility, public package bytes/hash/URL, art and catalog.
`lib/carrot-native-compatibility.json` defaults to `verified:false`; Main may
set verified true with a nonempty evidence reference only AFTER native QA of
the exact Steam build and these native pins:

- GameAssembly: `1fe16be4b8cd96b3aed4d3991a90a4e069b3388391041300bcaccedf077c3682`
- Metadata: `14701f6d397063fdee77dec4d55cc8e87dd4c21eb4891f4c4616834b783d203e`

`TIKMNG_CARROT_TEST_PACKAGE` may point to the EXTRACTED mod ZIP root to add its
read-only inventory/hash check to `tests/carrot-package.test.cjs`. Synthetic
install/repair/relaunch tests always run and do not start a game or access LIVE.
