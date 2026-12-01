# Profil Yarışması 0.4.1 — integration handoff

Owned scope: only `maintenance/profile-contest-0.4.1/**`. The full 0.4.0 source was copied; the old release is unchanged. No commit, push, installer, main catalog, launcher common cache or server relay changes were made. The 978 art/audio/vendor asset files match `assets-baseline.json` byte for byte.

## Behavior and diagnosis

- SDK-shaped inputs and normalized `avatarUrls` feed the existing game portrait downloader. Blank later events retain saved sources and the last valid game image.
- `changed()` refreshes existing Top identities from all known profiles, rather than only selected slots. This repairs late shared-cache upgrades for off-slot winners. It does not award, add, reset or recreate a deleted Top identity.
- Visible Top records whose audience entry has expired can resolve their saved identity again. They receive no artificial interaction counts and are never selected or started automatically. Selected and visible Top identities are refreshed by the existing tick/priority queue.
- Match, winner and Top rendering share a decoded-image handoff keyed by actual username (public `frame0` is a slot alias and cannot identify a person). Blank/pending updates retain the same person's decoded photo; an upgrade replaces it only after decoding. A different selected person cannot inherit the previous person's photo.
- Initial or upgrading media retries temporary 404/202 decode failures at most six attempts (initial plus five retries, approximately 9.25 seconds of delays). Requests use a `portraitRetry` query only in the DOM. Detached/replaced images stop their retry work. A permanent failure stops; a later server-state source update or reload can start a new attempt cycle.
- `/widget-overlay.html?room=…` and its `&view=top` remain the control screen's URLs. Game media aliases `/tikmng/media[/{uuid}]?room=…` also render the actual contest/Top view. A validated `x-tikmng-overlay-base: /overlays/{id}` establishes the game resource base, including images, frames, CSS, JS, SSE/poll and winner audio. No generic widget replaces this game.
- The normal 2/3/4 participant control sets the exact number of visible widget frames, including empty frames. The actual widget and relay-shaped game media alias use the selected count in one responsive row. Reducing the count clears out-of-range selected profiles; increasing it leaves those frames empty. Legacy saved out-of-range selections are cleared on restore. Count changes retain the existing idle/reset scoring behavior and never start a round or award/reset persistent Top wins. FPS layout, manual controls, Top limit/+1/remove/reset and audio ownership remain in place.

## Required main integration hook

`createHost({resolvePortrait})` is optional and is passed into each game room:

```js
resolvePortrait: async username => {
  // Read/observe the main launcher's existing owned cache association.
  // Return safe cached original image bytes when READY; no new SDK connection.
  return ready ? {bytes: Buffer.from(cachedBytes), source: 'launcher-cache'} : null;
}
```

Only bytes and optional source are needed; the game validates image bytes, size and dimensions. Do not pass `./api/portrait?...&v=0` as a remote avatar URL: the game's remote downloader deliberately accepts approved HTTPS avatar sources, not launcher-relative endpoints. Pending, null or rejected results never clear a known photo. Cached thumbnails are allowed as interim photos without relaxing the manual upload requirement of 512px. Higher/equal-size fresh cache content can replace an old photo, while lower quality cannot downgrade it. Manual photo overrides are preserved. Successful reads copy bytes into the game's persistent media cache, so local and relayed widgets use the same immutable game-owned image URL.

With the hook installed, selected and visible Top records recheck through the bounded two-worker game queue at a 5-second retry interval, including records with an existing HD photo. A cache ready after the frontend retry budget therefore still yields a fresh game state without reselection. Without the hook, the existing SDK URL/public-profile/VS provider paths remain; the game cannot access the common cache's private memory or invent a missing portrait association. The shipped runtime defaults do not open a connection independently; launcher supplies the existing connection and overlay factories.

Main must wire this option in the shared `profile-contest-launch.cjs` host creation. Main owns observation/persistence of the username→photo association, transient common-cache endpoint behavior and the relay. This branch does not modify them. Only the main integration can verify the real common-cache path end to end.

## Persistence and ownership

Room save: `<dataDir>/rooms/<room UUID>.json`, outer version 3; Top schema 1; atomic temp-file then rename. Profiles, Top rows and awarded run IDs keep their existing shapes. Portrait bytes/indexes stay in `<dataDir>/portraits/`. `launcher-room.json` remains launcher-owned. Loaded running rounds retain existing paused behavior. Photo-only updates refresh metadata and call existing idempotent award logic; they cannot generate another WIN for an already awarded run. Test rounds, manual edits and deletion/reset semantics retain their original rules. No new live connection or event type was introduced.

## Rebuild and checks

From the canonical repository root:

```powershell
node maintenance/profile-contest-0.4.1/build-package.cjs
python maintenance/profile-contest-0.4.1/verify-package.py
```

From `maintenance/profile-contest-0.4.1/source`:

```powershell
pwsh -NoProfile -File tests/release-gate.ps1
```

`build-release.cjs` creates `host.cjs` and `dist/widget-bundle.js`. `build-package.cjs` checks all asset baseline hashes, builds and creates `artifacts/profile-contest-0.4.1.zip` plus `package-contents.json`. Runtime ZIP includes only dist/, host.cjs and package.json. Dependency versions remain unchanged. Local `source/node_modules` is a junction to the authorized existing `outputs/profil-yarismasi-candidate-0.4.0/node_modules`; it is neither shipped nor a new dependency. Standalone rebuilds need those pinned existing dependencies or an ordinary install from the unchanged lockfile dependencies.

`changed-files.json` and `SOURCE-CHANGES.patch` enumerate the exact source delta against 0.4.0. Test evidence and limitations are in `TEST-REPORT.md`; all QA data is isolated under source/qa and excluded from the runtime ZIP.
