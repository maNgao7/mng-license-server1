# SummerForANT headless bridge, v1

`desktop.cjs` is an Electron **main-process** entry. It creates no window and
registers no renderer IPC. It reuses the actual Carrot desktop atomic settings,
exact-path process guard, durable outgoing journal, gift/like/follow receipt and
delta normalization, sender profiles, portrait cache and LIVE ownership modules.
`bridge/SOURCE.json` records source and resulting SHA-256 values. The SSE client
comes from the installed Launcher **8.0.23**; Carrot's `data.meta` pass-through is
retained. No Launcher credentials or account files are copied/read.

## Runtime and paths

- Parent stages Electron, `desktop.cjs`, `package.json`, `bridge/`, `assets/`.
  Start the staged directory through Electron; Node imports do not start it.
- `ANT_GAME_ROOT`: game directory containing **Summer For Ant.exe**. If installed
  in `<game>/TikMnGLauncher`, default is its parent; source checkout default is
  `../game`. `ANT_USER_DATA`: save directory, default
  `%APPDATA%/TikMnG/AntGarden/v1` (also forwarded to the child game process).
- Process lookup is fixed to `Summer For Ant.exe`, then checks its full absolute
  executable path. An existing matching process is attached; unreadable paths
  fail closed. There is one bridge instance per save root. The bridge never
  terminates a game process. It exits when its launched/attached game exits.
- Every path below `control/` is relative to `ANT_GAME_ROOT`.
- Settings: `<ANT_USER_DATA>/tikmng-actions-v1.json`.
  Journal: `<ANT_USER_DATA>/tikmng-outgoing-v1.json`.
  Electron instance data: `<ANT_USER_DATA>/launcher-v1/`.
- Settings seed from `assets/settings/default-actions-v1.json` beside desktop;
  legacy staging at `<game>/TikMnGAssets/default-actions-v1.json` is supported.
  Catalog prefers `<game>/TikMnGAssets/gifts.json`, otherwise bundled
  `assets/settings/gifts.json`. Explicitly empty saved rules stay empty.
- Dependencies resolve from the staged module tree, `bridge/runtime/node_modules`
  or `runtime/node_modules`. `ANT_NODE_MODULES` can point to an existing local
  `node_modules` during development (`BALLOON_NODE_MODULES` remains compatible).
  Standalone LIVE uses the self-contained dependency closure now staged at
  `bridge/runtime/node_modules`: SDK **2.4.4**, `ws` **8.22.0**, 60 packages,
  1,651 files / 10,978,995 bytes. Shared-owner transport uses Node built-ins only.
  There are no drive-specific dependency paths or install/download steps.

The closure prefers actual installed Launcher 8.0.23 archive files, preserves
nested `node_modules` paths, and fills the one builder-omitted declared package
`@types/http-cache-semantics` from the existing Forza 0.5.5 tree. Required dependency
ranges and every staged resolution were verified; SDK and ws imports passed
offline. Electron and unrelated root packages were excluded. Optional ws native
peers `bufferutil`/`utf-8-validate` are absent in the active installation and stay
absent; ws provides its normal JavaScript path.

`bridge/runtime/DEPENDENCIES.json` records versions, origin, dependency resolution,
package file hashes/counts and original license files. All available license
files were copied; `THIRD-PARTY-LICENSES.txt` indexes them and preserves declared
license metadata. Four original packages (`@bufbuild/protobuf`, `agent-base`,
`https-proxy-agent`, `tiktok-live-api-sdk`) contain no standalone license text;
that absence is recorded explicitly, without fabricated replacement text. No npm
network access was used. Package hashes cover sorted relative file paths plus
NUL plus file bytes, excluding separately recorded nested dependency packages.

## Session ownership

Normal standalone opening waits for an explicit `connect`. Automatic connection
is allowed only when `ANT_LAUNCH_USERNAME` (or `MNG_TIKTOK_USER`) accompanies a
complete shared-owner pair:

| Pair | Transport |
| --- | --- |
| `MNG_SHARED_LIVE_URL` / `MNG_SHARED_LIVE_TOKEN` | Launcher 8.0.23 SSE SDK relay |
| `MNG_LIVE_OWNER_URL` / `MNG_LIVE_OWNER_TOKEN` | Existing owner `/connect` + `/state` polling |
| `MNG_FORZA_PUBLISHER_URL` / `MNG_FORZA_PUBLISHER_TOKEN` | Existing publisher `/poll` |

Shared connection failure, incomplete/invalid configuration or account mismatch
never opens an independent connection. Without shared configuration, the reused
owner detector checks ports 31975, 31976 and 44181 before standalone SDK creation
and while connected; discovering an owner stops the independent subscription.
`disconnect` releases this bridge's subscription, not the Launcher's session.
Connected requires a verified real room ID; a bridge heartbeat is not LIVE proof.

Raw SSE/SDK gift combos use cumulative counts; owner `/state` rows already carry
normalized deltas (`isDelta: true`). These paths retain Carrot's distinction,
history rejection, alias receipts, same-room follow dedupe and personal like
remainders. Same delivery earns zero extra; a new event/new threshold earns again.
Reconnection does not reset persisted receipts or grant old gifts retroactively.

## Native -> bridge requests

The **actual Carrot directory is `control/outbox/`**, originally polling only
12-digit `.json` names and accepting `Action`/`Text`. ANT retains that directory
and also polls **`control/ui-inbox/`** with the same envelope. Write to either one,
never both. Neither is `control/inbox/` (the opposite direction).

Publish a complete UTF-8 JSON file through a temporary file + rename in the same
directory. Names match `[A-Za-z0-9_-]{1,128}.json`; timestamp/sequence names preserve
order within a directory. Poll interval 150 ms, at most 32 files per directory per
pass, at most 64 KiB per request. `outbox` is visited before `ui-inbox`; do not rely
on ordering across the two directories. `Id` is optional, bounded for display;
use a globally unique stable ID and unique filename for each logical UI command.

| `Action` | Additional fields | Behavior |
| --- | --- | --- |
| `connect` | `Text: "account"` | Start/reuse the selected session; `@` is accepted. Async result is in bridge status. |
| `disconnect` | none | Cancel pending connection/reconnect and stop this subscription. |
| `save_rules` | `Settings: {schema:1,rules:[...],interactions:{...}}` | Validate and atomically save before activation. JSON in `Text` is also accepted. |
| `reload_rules` | none | Reload the settings file if native wrote it atomically itself. |
| `test_action` | `TestAction: "helper_timed", Amount: 30` | Queue a durable manual action without changing mappings. `Text` can replace `TestAction`. |
| `get_state`, `open_rules` | none | Republish native menu state; UI visibility remains native-owned. |

Example:

```json
{"Id":"ui-123","Action":"test_action","TestAction":"plant","Amount":100}
```

Successful requests are removed after their result/settings/queued action is
published. Invalid requests move to `control/ui-errors/<directory>-<filename>`;
`menu-state.lastCommand` reports `{id,ok,error}`. Outgoing persistence/delivery
failure retains requests for retry and stops LIVE. A connect command's `ok:true`
means accepted; use `bridge-status` for the eventual connection result. No browser,
poster download or Carrot-specific `manga`/viewer-join command is carried over.

## Settings and seven actions

```json
{
  "schema": 1,
  "rules": [{"giftId":"5655","action":"plant","amount":100}],
  "interactions": {
    "like": {"enabled":false,"threshold":100,"action":"plant","amount":100},
    "follow": {"enabled":false,"action":"helper_timed","amount":30}
  }
}
```

| Action | Amount unit / configurable range | Initial gift |
| --- | --- | --- |
| `plant` | fruit added, 1–1,000,000 | Rose/Gül `5655`: 100 |
| `collect` | fruit removed/collected, 1–1,000,000 | TikTok `5269`: 100 |
| `upgrade_tool` | tiers, 1–1,000; native clamps to its own real tool range | `5282`: 1 |
| `downgrade_tool` | tiers, 1–1,000; native clamps to its own real tool range | `8913`: 1 |
| `helper_timed` | seconds, 1–3,600 | `7934`: 30 |
| `prison` | seconds, 1–3,600 | `6064`: 30 |
| `prison_release` | seconds removed, 1–3,600 | `5827`: 30 |

Only these action names are accepted. Maximum 128 rules, one per numeric gift ID.
Likes and follows initially disabled. Like threshold 1–100,000; interaction fruit
amounts retain Carrot's 1–1,000 limit. Cumulative gift deltas/new like thresholds
multiply `Amount`; `Triggers` records how many triggers are represented. Native
must interpret aggregate timed-helper seconds with that trigger count. A helper
works for its configured duration; world/target capacity does not cancel it.
Native owns actual fruit, equipment, timed work, prison and round behavior.

Settings are fsynced and atomically renamed before activation; a failed save does
not activate unsaved rules. Unreadable startup settings remain on disk, set
`settingsError`, disable event actions and leave the bridge/menu usable for repair.
They are never silently overwritten by an update or new round.

## Bridge -> native files

All files use flushed temporary-write + rename. Native should tolerate a missing
or replaced file and retry its next normal poll; never consume `.tmp` files.

| Path | JSON shape / purpose |
| --- | --- |
| `control/bridge-status.json` | `{status,username,roomId,message}`. Status is `disconnected`, `connecting`, `connected` or `error`; offline waiting maps to disconnected. No tokens. |
| `control/gift-catalog.json` | `[{id,name,coins}]`, numeric IDs as strings. Publishes initial bundled entries and shared-owner catalog updates. |
| `control/menu-state.json` | `{schema:1,settings,gifts,status,launcher:{ready,message},catalogError,settingsError,pendingActions,outgoingError,lastCommand}`. Written when changed. |
| `control/bridge-ready.json` | `{at:<epoch-ms>}` every 150 ms; bridge heartbeat only. |
| `control/portraits/<Avatar>.png` | Reused bounded Carrot sender/action portrait cache; may arrive after the action. Identity/action execution never waits for it. |
| `control/inbox/<sha256(Id)>.json` | Durable outgoing action envelope below. |

Native publishes **`control/state.json` with `{"Ready":true}`** (`ready:true` is
also accepted) at least once every 10 seconds, preferably once per second.
Set false while native world/journal/checkpoint is unavailable; optional `Error`
or `error` explains why. Bridge requires a live matching/started process and this
fresh native readiness before handing over actions. Queued actions remain durable
while false/missing/stale, and continue when ready becomes true. The bridge does
not rewrite native state or reset native gameplay.

```json
{
  "Id":"<64 lowercase hex>", "Action":"plant", "Amount":100, "Text":"",
  "Sender":"Visible nickname", "SenderHandle":"viewer",
  "Source":"gift", "TriggerCount":0, "GiftName":"Gül", "GiftId":"5655",
  "Avatar":"<portrait-cache key or empty>", "Triggers":1, "GiftCount":1
}
```

Fields keep Carrot's exact PascalCase spelling. `Source` is `gift`, `like`,
`follow`, or empty for manual tests; test commands have no real sender/gift.
`Sender` is nickname, `SenderHandle` normalized handle. `Avatar` is a cache key,
not a URL or an arbitrary filename. A late portrait must not replay the action.

The durable outgoing journal commits the normalized action **and normalization
receipts together before inbox delivery**. It holds up to 128 pending actions;
flush budget is eight per pass; native inbox capacity is 128. Capacity waits do
not discard accepted work. Receipt capacity is 50,000 and fails closed without
eviction. Persistence errors stop LIVE and keep accepted work/IDs. A corrupt
journal is preserved and blocks LIVE delivery; it is not silently cleared.

Inbox publication is the bridge's delivery boundary, **not native completion**.
A crash during outgoing cleanup may redeliver the same `Id`. Native must first
durably accept that ID plus remaining work, then remove its inbox file; duplicate
IDs do nothing. Preserve native receipts/checkpoints across rounds/restarts.
The bridge does not implement native action receipts or claim exactly-once native
effects without that journal. Never erase pending queues for a new round.

## Verification and handoff

`node bridge/check.cjs` passed: syntax parsing of all 16 CJS sources and one
offline smoke through the real desktop request poll, settings, normalizers and
durable outgoing modules. It checked Rose/TikTok defaults, both request paths,
combo repeats, new like thresholds, same-user follow repeats, persisted replay
receipts, manual-test settings isolation, readiness waiting/resume, invalid
actions, exact-path matching and incomplete shared-owner failure. App, timers,
game process and session are injected; no game, Electron, SDK connection or
publication was started. Temporary check data was removed.

Native readiness/receipts integration, actual game opening/rounds/save-reopen,
real LIVE delivery and visible/HD portraits remain for the parent integration.
No C# or game files were changed by this bridge task.
