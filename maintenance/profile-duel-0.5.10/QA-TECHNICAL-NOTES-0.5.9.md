# Teke Tek Profil 0.5.9 candidate — portrait preservation

Prepared 29 November 2026. Isolated, unpublished game candidate. No Fetih, launcher, catalog, server, installed game, or live account changes are included.

## Source and ownership

The catalog `work/snake-video-launcher-7034/content-defaults.json` identifies stable Profile Duel 0.5.8. Its local release is `D:/TikMnG-Profile-Duel-058-Release/profile-duel.zip`, SHA-256 `5a6ac741231f8c28af1189ed89f786ed8a48a9eea3015e47537a43b085451d28`. The working source is `outputs/profile-duel-release-0.1.0`; all its release files matched the extracted stable package before this candidate was changed. No Profile Duel stable source was found within `D:/TikMnG/` itself. This candidate is in a separate workspace directory and reuses the existing fast-check dependencies through a node_modules junction. No dependencies were installed or upgraded.

The Codex Game Studios UI programmer role was read and applied in-session; this was not an independent review or delegated task.

## Reproduced cause and narrow change

The normal `web/launcher-control.mjs` Start button sends `{left, opponent, durationSeconds}` to `/api/live/start`. Those identities carry no portrait. In 0.5.8, `choosePlayers` and `chooseOpponent` rebuilt profiles using only this request and `getCachedProfile`. An unavailable cache erased existing URLs; a pending cache replaced them with `./api/portrait?...&v=0`. Thus both selected portraits and nicknames could disappear as the round started, despite previously decoded event portraits.

Only `src/launcher-adapter.mjs` changes runtime behavior. `resolvePlayerProfile` combines the currently selected profile, observed participant profile, incoming identity, then the shared cache through the existing `mergeProfile` policy. `choosePlayer`, `choosePlayers` and `chooseOpponent` use that same resolution. A ready shared-cache portrait still wins; a pending or missing cache preserves the last known portrait and nickname. Both profiles are resolved before changing slots, preserving identity during swaps. Selected profiles also survive participant-map eviction.

There are no changes to event normalization, scoring, timers, winner retention, replay receipts, state schema, widget rendering, security policy or host portrait downloading. The initial suspicion about nested portrait payloads was not established as the cause of this reproduced normal-start failure and was not changed.

## Existing session, event and storage contracts

- Connection owner: the launcher supplies `subscribeSharedEvents(type, payload, metadata)`. The game accepts only the selected channel with `metadata.source === 'live'` and opens no TikTok connection.
- Existing event identities and completed-gift normalization remain in `src/launcher-adapter.mjs`; core scoring/deduplication and schema 1 snapshots remain byte-identical in `src/core.mjs`. Duplicate gifts remain consumed across round resets and same-channel reconnects.
- Profiles: usernames and nicknames remain separate. The host owns `widgetPortraits`, persistent cache `userData/widget-portraits-v1`, and game endpoint `/api/portrait?username=...`. This candidate writes no profile cache, credential, winner record or ranking file.
- Settings: host persistence remains `profile_duel_gifts_v1` through `onGiftConfig`/`giftConfig`; the game adds no settings file.
- Hosted widget: the existing host `profile-duel-overlay.cjs` rewrites portraits to `/widget/gift-assets/portrait-<uuid>.png`. It still requires real host cache bytes. This game-only fix cannot repair a host/CDN download failure or server relay delivery failure.

## Validation and limits

`tests/portrait-start.test.mjs` fails all three tests against unchanged 0.5.8 and passes all three after the fix. The full existing release gate passed 40/40 tests. The native fixture uses the existing launcher `launchProfileDuel`, its actual profile normalizer extracted without evaluating main.js, and its existing shared feed/relay adapters. HTTP PNG fixtures replace real portraits; no live owner/connector is created. Baseline 0.5.8 loses both widget images on normal Start; the candidate preserves them, upgrades to delayed cache bytes and renders the existing relay widget.

After the local checks, the user authorized reading the existing owner descriptor for a bounded live check. `qa/portrait-live.mjs` passes its URL/token only through the child environment; neither value is logged or copied into artifacts. `qa/native-live.cjs` reuses the existing `owner.cjs` authenticated HTTP adapter, makes only GET `/state?after=0` and `/portrait/<username>` calls, and never imports the SDK or calls `/connect`, `/ack` or `/disconnect`. Keeping `after=0` avoids consuming the shared journal belonging to Fetih. Initial rows, if any, seed participant identities without applying historical gifts; only newly observed sequences enter the candidate feed.

The live check passed on the existing @jezzy.pubg owner: two real JPEG portraits (719x719 and 896x896) decoded and remained visible in the native candidate and its separate local widget after normal Start. A ten-second round completed and the next round was cleaned. The observation contained 11 like events, 15 member events, 2 follows, 5 chats and 1 gift, with 30 observed participants and no owner transport faults. Gift receipt was observed; configured live gift scoring was not separately established. The candidate's windows and HTTP listener closed; the user's owner remained connected and untouched.

The check validates real bytes from the existing owner's portrait endpoint, not a new direct CDN-download implementation. Deployed HTTPS/OBS delivery remains untested. Further work: review the isolated patch and separately verify the deployed widget if desired; publication is explicitly outside this task. Temporary Electron QA profile folders remain because automatic approval review rejected their recursive removal as `blocked by policy`; they are excluded from the package.

See `TEST-REPORT-0.5.9.md`, `qa/portrait-baseline-result.json`, `qa/portrait-pipeline-result.json` and the candidate package manifest for evidence.
