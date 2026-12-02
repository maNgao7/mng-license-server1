# Balloon House local sidecar — protocol v1

This is an isolated local bridge prototype, tested by `../tests/bridge.test.cjs`.
It does not edit Godot, launch another game, load saved accounts, connect at
startup, send chat messages, or publish anything. The Godot client owns gameplay,
round transitions, the selected username and saved gift/interaction assignments.

## Run

From the workspace root, using the existing Node executable:

```powershell
node apps/balloon-house/bridge/server.cjs
```

Default endpoint: **`ws://127.0.0.1:21984/`**. No network-wide bind or HTTP API.
`BALLOON_BRIDGE_PORT` accepts decimal ports 1–65535. Port 0 is available only to
the programmatic test factory. A busy port fails visibly; it never kills the
other process or selects a different port silently. Ctrl+C closes this sidecar.

No installation is needed in this workspace. `ws@8.22.0` and, only on an explicit
standalone LIVE request, `tiktok-live-connector@2.4.4` are resolved from the existing
Ring runtime. Resolution checks ordinary Node resolution, then
`BALLOON_NODE_MODULES` (an existing `node_modules` directory), then
`BALLOON_LIVE_RUNTIME/runtime/node_modules`. The default runtime root is the
workspace-relative `work/ring-release-7038/game/Ring/resources/app/runtime/shared`.
No installed dependency or other game is changed. This fallback makes the local
preview runnable; it is not a standalone redistributable package.
All action/profile/like normalization imports stay inside `bridge/`, so copying
that directory to a desktop build preserves them. The build still supplies its
installed Node packages through the resolution paths above.

## Exact WebSocket contract

Send one JSON text object per WebSocket message. Paths other than `/`, binary
messages, unknown commands, arbitrary injected gifts/actions and nonlocal browser
origins are rejected. Native Godot clients can omit `Origin`. One game socket is
allowed; a second receives an error and close code 1008.

Game → bridge:

```json
{"type":"configure","rules":[{"giftId":"5655","action":"add_balloons","amount":2}]}
{"type":"connect","username":"<selected_username>"}
{"type":"disconnect"}
```

Replace `<selected_username>` with the user's selection. Leading `@` and case are
normalized; 2–32 ASCII letters, digits, underscores and dots are accepted. Opening
the socket or configuring bindings does not connect LIVE. Repeated connect to
the active username reuses the current subscription. A different selection
retires only this sidecar's previous connection/subscription.

`configure` atomically replaces all gift rules and, when supplied, the optional
`interactions` object below. `rules: []` removes all gift bindings. The initial
gift configuration is empty. Each gift has one binding, with one of:

- `add_balloons`
- `pop_balloons`
- `upgrade_weapon`
- `downgrade_weapon`

`giftId` is a positive decimal ID (string recommended; integer JSON numbers also
accepted). Leading-zero aliases count as duplicates. `amount` must be a JSON
integer **1–1000**, with at most **128** rules. Missing/invalid IDs, duplicates,
unknown actions and noninteger/out-of-range amounts reject the entire update and
leave the previous rules intact. A validation error sends an error status but
does not tear down an otherwise healthy LIVE subscription.

## Optional like/follow actions

The game may include this nested object in the same configure message:

```json
{"type":"configure","rules":[],"interactions":{"like":{"enabled":false,"threshold":100,"action":"pop_balloons","amount":1},"follow":{"enabled":false,"action":"add_balloons","amount":10}}}
```

These are the exact defaults: **both interactions are disabled** until the user
selects them. Gift-only configure messages preserve the current interactions;
supplying `interactions` replaces the interaction configuration. Omitted `like`
or `follow` entries get their disabled defaults; `{}` disables both. The complete
gift array is still required. The bridge does not persist configuration itself.

Each supplied binding needs a boolean `enabled`, a supported `action` (the same
four names as gifts), and integer `amount`. Balloon amounts are **1–1000**;
weapon amounts are **1–5**. Like bindings also need integer `threshold`
**1–100000**. Disabled bindings are validated too. Unknown interaction kinds,
null/array bindings and invalid fields reject the **entire** message: gifts,
interactions and pending like remainders remain unchanged. Legacy gift validation
keeps its original **1–1000** limit for every action, including weapon gifts.

`createActions` exposes `configureInteractions(value)` (returns enabled count)
and `ingestInteraction(type, payload, context)` (one action object or `null`).
`configure(rules, interactions?)` validates both configurations before committing.
The normal game entry remains the JSON WebSocket protocol; arbitrary client
like/follow/action injection commands are not accepted.

Likes use the existing LIVE packet delta `likeCount` (also `like_count`/`count`),
never a room-wide `totalLikeCount`. The shared pure normalizer identifies batches
using event IDs, or its verified room-total/time fallback when no event ID exists.
An explicit `isDelta: false`, a missing delta, or an unidentified sender is ignored.
For each channel, real room and sender, every accepted packet immediately computes
`total = remainder + delta`, emits `floor(total / threshold) * amount` in **one**
action, and retains `total % threshold`. No series-final flag is needed. For
threshold 100 and amount 2, counts 40 then 275 yield no action then amount 6,
leaving 15. A changed like enable/threshold/action/amount clears all old like
remainders without emitting anything. Identical config and gift-only edits keep
remainders, as does reconnecting to the same room.

Follows reward a real sender only once per channel/room, even if later packets
have different event IDs. Both a known user ID and its username alias are
remembered, so richer profiles and renamed handles do not earn another reward.
Disabling/reassigning follow does not clear that receipt. A confirmed new room
has a separate scope. There is no room identity inferred from a journal restart.

Valid disabled interactions consume receipts too: they do not bank likes or
retroactively reward follows after assignment. Historical/initial/replay/test
packets and non-live metadata are ignored. Event ID receipts are scoped to
channel, room and interaction type, independent of claimed sender. Missing or
conflicting real-room metadata is rejected. A packet delta or aggregated action
over **1,000,000** fails explicitly and stops this subscription, matching the
existing gift overflow policy; no partial action is emitted.

Bridge → game:

```json
{"type":"status","status":"disconnected","message":"Waiting for an explicit connect request."}
{"type":"status","status":"connecting","message":"Connecting to the selected LIVE owner."}
{"type":"status","status":"connected","message":"..."}
{"type":"status","status":"error","message":"..."}
{"type":"action","id":"<64 lowercase hexadecimal characters>","action":"add_balloons","amount":2,"sender":{"username":"<sender_username>","nickname":"<display_name>","userId":"<id_or_empty>","avatarUrl":"<https_url_or_empty>"}}
{"type":"gifts","gifts":[]}
```

`sender` is an **object**, not a string. The verified profile reader binds the
username, nickname, ID and SDK portrait to that sender and prefers large over
medium/thumbnail portraits. This sidecar performs no portrait downloads and
creates no portrait cache; an absent avatar is the empty string. It never
fabricates a viewer identity. The optional catalog is currently empty; no gift
discovery or default assignments are invented. The game can retain its own gift
picker and send selected IDs through `configure`.

Configuration success is a `status` frame with the current LIVE status and
`message: "N gift rules applied."` for legacy gift-only use. When interactions
are supplied or enabled, it appends `" M interactions enabled."`, with the count
of enabled like/follow bindings. This exposes no account, room, receipt or token.
LIVE's internal offline/waiting state is
exposed as `connecting` with its real explanatory message. Unchanged LIVE status
snapshots are suppressed. Messages are descriptive; the client should branch on
`type` and `status`, not translated message text.

`action.amount = rule.amount × newly accepted gift count`. There is no round
start, reset or automatic gameplay command in this protocol. Keep game-side
`action.id` deduplication as well; there is no action acknowledgment/retransmit
extension in v1.

## LIVE ownership and verified reuse

Ownership is selected only after an explicit `connect`, in this order:

1. `MNG_SHARED_LIVE_URL` + `MNG_SHARED_LIVE_TOKEN`: the existing launcher's verified
   `createGameLiveClient` consumes authenticated SSE and calls its `/connect`.
   Its disconnect only aborts this subscriber; the launcher publisher remains up.
2. `MNG_LIVE_OWNER_URL` + `MNG_LIVE_OWNER_TOKEN`: consume the authenticated
   owner-helper protocol (`POST /connect`, `GET /state`). This uses already
   normalized positive gift deltas. The legacy `MNG_FORZA_PUBLISHER_*` helper
   environment is also recognized and consumes only `GET /poll`.
3. Without any owner environment, reuse the existing `createLiveSession` and
   `tiktok-live-connector`, with `processInitialData: false`. Before opening an SDK
   connection, and every second while it is owned, the verified `detectOwner`
   helper checks the existing launcher ports 31975, 31976 and 44181. A detected
   owner blocks/stops the standalone connection and requires shared environment.

Incomplete, invalid or unreachable owner environment **never** falls back to an
independent SDK connection. Tokens stay in environment/HTTP headers; they are not
sent to Godot, logged, or written to files. A missing adapter for an owner on an
unadvertised, nonstandard port cannot be discovered by the known-port guard;
launchers must pass their sharing environment. The existing launcher remains
responsible for account selection and the actual connection's single ownership.

Disconnecting, closing the game socket, overflow, shutdown or replacing a pending
attempt invalidates this sidecar's generation and removes its listeners/timers.
Late SDK factory/connect results are retired by the verified session; a stale
attempt cannot replace the current raw gift listener. No `POST /disconnect` is
ever sent to a remote owner. The sidecar does not import owner-helper's server or
start an additional launcher service.

`onLike(payload, context)` and `onFollow(payload, context)` run alongside
`onGift` on that same connection/subscription. SDK and shared SSE callbacks use
the verified connected session's username and real room. Raw listeners retain
history/source metadata; SDK social-follow packets use the same mapping as the
verified session. Retired attempts cannot dispatch into a replacement connection.
HTTP owner/legacy publisher rows dispatch like/follow deltas when their response
status or event includes a real room ID. The currently installed older helpers
omit room IDs; those helpers continue delivering gifts but **skip interactions**
until real room metadata is available. No extra SDK connection is opened to fill
that gap. Gift HTTP receipt scope remains unchanged.

## Replay, combos and capacity

The copied Ring `createGiftNormalizer` handles the actual SDK/profile shapes.
Raw gifts use the same pre-final-filter listener as Ring, attached to the single
existing connection. A stable combo group maintains a high-water count per
channel, room, sender and gift. For a rule amount of 2, cumulative counts 1 → 3
emit amounts 2 → 4. Repeated/reordered finals, including finals with a different
message ID, emit nothing; a later larger cumulative total emits only the increase.
An ambiguous streak without a stable group is ignored. Owner-helper gifts are
already deltas; they are never processed as raw cumulative combos.

Receipt hashes survive explicit disconnect, socket reattachment and rule changes
for this bridge process. Owner event scope remains stable across a journal restart
so its repeated normalized IDs cannot replay. Historical/initial/replay/test
markers and non-live metadata are rejected. Invalid gifts do not consume a
receipt. Unassigned valid gifts do consume a receipt, so later assignment never
backfills them. Joining a remote owner drains its preexisting journal as a
baseline before accepting fresh events. `GET /state?after=...` uses the existing
owner protocol's sequence acknowledgment semantics; the owner journal is never
deleted or reset by this sidecar.

Limits: 16 KiB incoming frames, 256 KiB outgoing buffered bytes, 50,000 receipt
keys, 250 rows per owner response and 1,000,000 per gift count/resulting action.
Like packets share the same 1,000,000 delta limit. Interaction receipts and follow
identity aliases share the 50,000-key capacity with gifts; an identified first
follow can require three keys. Capacity is checked before mutating a packet's
receipts or like progress.
Receipts are never silently evicted. Receipt/count overflow stops this sidecar's
subscription and reports an error. A slow game closes with code **1013** and a
backlog reason, stopping this source instead of accumulating an unbounded queue.
There is no offline action backlog or automatic replay after game disconnection.

No mutable account/rule/receipt/save files are written. Gift and interaction
rules persist across an explicit LIVE disconnect but clear when the game socket
closes; optional interactions revert to disabled. Receipts are
in-memory and reset when the bridge process exits; durable replay protection
across sidecar process restarts is outside this prototype. The Godot client owns
any versioned/atomic settings or gameplay saves.

## Sources and verification

`runtime/sources.json` records the five narrow, unmodified source copies and their
SHA-256 values. No launcher account files, credential stores, large art assets or
dependency stacks were copied. The ownership/session/profile modules come from
the verified Ring shared runtime; the SSE consumer comes from its launcher.
`runtime/like-normalizer.cjs` bundles only the pure `normalizeLiveLikes` function
and its three utilities, unchanged from
`work/ring-release-7038/launcher/lib/forza-publisher.cjs` (source SHA-256
`a3f71c4c0ea931bb60773b6748fcacdd5e7af33ab4ec37d8f81e01d3b726e517`).
This is a source provenance path, never a runtime import. Its delta interpretation
is also documented in Ring's `src/live-client.cjs` `receiveLike`: `likeCount` is
the packet delta, `totalLikeCount` the room snapshot. The bundled helper imports
only `node:crypto`; it does not start the publisher, read accounts or download
anything. The original five copied runtime files remain unchanged.

```powershell
node --test apps/balloon-house/tests/bridge.test.cjs
```

Latest local result: **34 tests passed, 0 failed**, exit code 0, Node v24.20.0.
The test suite exercises the real WebSocket entry and actual CLI startup, replay
and combo deltas, invalid/atomic configuration, session cleanup, late factory
results, reconnects, receipt/backlog caps, actual launcher SSE server with a fake
LIVE owner, normalized-owner HTTP fixtures, journal restart, and legacy publisher
polling. The original 18 tests remain intact. Added regressions cover disabled
receipt consumption, atomic gift/interaction configuration, boundary validation,
per-sender remainders, multi-threshold packets, rule changes, follow identity
aliases, history/test rejection, real-room scoping, SDK retry/reconnect, shared
SSE/HTTP journal replay, missing-room legacy helpers, and capacity failures. A
copied desktop-style bridge outside the workspace starts in a fresh Node process
and delivers like/follow actions through its real WebSocket entry using a fake
SDK and installed `ws`; no workspace source module is available there. Fixtures,
temporary copies and CLI child processes are cleaned up by the tests.

Changed CJS files also pass `node --check`. Syntax evidence is separate from
behavior tests. The existing project `tests/release-gate.ps1` already runs the
Node test file above; this bridge task does not edit it or run Godot checks.
No Godot files were changed, Godot
gameplay/visual/audio checks were not run, and **no real LIVE account, gift delivery
or real portrait retrieval was tested**. No GitHub/Render release was performed.


## Action notification metadata (29 November)

Applied action messages keep their original IDs, amounts and sender mapping. An optional `presentation` object identifies `source` (`gift`, `like`, `follow`). Gifts carry `giftId`, `giftName` and the newly applied `giftCount`; a streak delta of 1 after 10 shows one gift, not eleven. Likes carry the threshold count consumed in this award; follows carry one trigger. The game chooses gift imagery from its packaged catalogue by ID. No gift is reclassified as chat. Portrait reads are separate asynchronous, bounded HTTPS CDN requests; they never gate action delivery. Real LIVE evidence for this revision is in `qa/live-hud-evidence.json` in the game project; the older no-LIVE test scope above remains historical.
