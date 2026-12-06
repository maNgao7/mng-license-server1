# Orbit 7.1.0 / published Launcher 8.0.7 compatibility

Verdict: no remaining compatibility blocker in the approved scope. A game-only
release works with existing Launcher 8.0.7. Local gift-widget.html and the largest
local fallback are accepted scope; no new HTTPS gift mode is required.

## Final stable-package checks

Ran against D:/TikMnG-Orbit-Release-20261207/package:

```powershell
$env:ORBIT_COMPAT_GAME = 'D:/TikMnG-Orbit-Release-20261207/package'
rtk proxy node --test --test-name-pattern 'actual game|staged stable' outputs/orbit-release-20261207/compatibility/orbit-launcher-807.test.cjs
```

Exit code 0; 2 tests passed, 0 failed; 542.7981 ms. Captured output:
stable-focused-test.txt.

- Actual stable Orbit server consumed Launcher 8.0.7's real game-live-server.cjs
  with a synthetic owner and loopback SSE. No TikTok account or external LIVE
  connection was used. One owner/subscription; gifts reached the dedicated SSE
  counter without entering simulation; chat reached the normal game adapter.
- Actual 8.0.7 game-widget-host/spec consumed the stable server's leaderboard and
  winner snapshots as readers. No additional owner was created.
- Actual installer code selected the staged catalog's complete archive for cached
  7.0.4 and 7.1.0-preview.2 installations. Both report updateAvailable=true.
  Download was intercepted immediately before network/large disk writes; URL,
  SHA-256 and byte count matched the staged descriptor exactly. Active prior
  versions remained unchanged by this evidence check.

Earlier focused run against the approved preview: exit 0, 4/4 passed. This also
proved real small-ZIP extraction/activation/settings preservation, stale inline
supplement replacement, remote revision selection and existing widget route
limits. It was not repeated after success. Parent owns the full release gate and
additional loader/migration regressions.

## Exact release/catalog requirements

The inspected staged descriptor at repository/content-defaults.json is correct:

- revision: 2026120701; Orbit version: 7.1.0; launcher version remains 8.0.7.
- URL: https://github.com/maNgao7/mng-license-server1/releases/download/orbit-7.1.0/mng-orbit-7.1.0.zip
- bytes: 711193510
- SHA-256: 57a18a1d5b90025a63e8a14f7e7f05ae8ffac77bb5f9125137be4f293adca339
- Orbit.files must be ABSENT, not an empty array. All five old overrides have
  correctly been removed. No supplemental assets/metadata need publishing.

Parent stages the complete archive and its existing repository catalog/migration
changes: content-defaults.json, content-management.js and the referenced
content-bootstrap-pre-orbit-7.1.0.json baseline, with its release tests. The
migration filename is subject to parent's chosen existing naming; this review
does not edit that migration. No Launcher source/default catalog, installer,
portable or latest.yml update is needed.

Why removal matters: platform.cjs:85-99 strips files only for a fresh install.
game-library.cjs:594-595 uses files instead of the ZIP for an existing install.
Its inline manifest copies the old installation then overwrites listed paths
(lines 483-484, 548-558). Keeping the old five-file list would retain old frontend
content and replace server.js/package files while marking the install 7.1.0.

Specifically, the current bundled launcher-live-client.cjs is still identical to
the old supplement: 6435 bytes, SHA-256
0af5a723419cd7ef30e8918755425a693f36c0654228d975dd07a79c2e41d046.
There is no current client-byte downgrade, but any newer client would be
overwritten by that descriptor. Removing the entire files property prevents
this and delivers the complete new package to existing installations.

## Published Launcher and relay evidence

Public GET snapshots are saved as production-catalog.json and
published-launcher-release.json. They confirm published stable Launcher 8.0.7
and the then-production Orbit 7.0.4 catalog at revision 2026120604. GitHub's
8.0.7 setup digest/size match the production catalog and local release metadata.

launcher-asar-match.json verifies seven reviewed runtime source files match the
8.0.7 packaged app.asar byte-for-byte. Packaged version/dependencies also match;
package.json differs only because build/dev metadata is stripped by packaging.
The older outputs/launcher-update-8.0.0 source is not the active 8.0.7 source.

807 already refreshes the remote catalog on startup, manually, periodically and
before updating an installed game. Orbit has no published-games override forcing
its old version. See lib/platform.cjs:72-99,179-190,203-216,421 and main.js:3420.

The existing Orbit public widget spec has ranking/winners modes and accepts the
unchanged leaderboard/winner message shapes. Local gift SSE has no shipped
public relay route/spec. That is expected for this approved release: no server
overlay document/spec or relay change is necessary for the explicit local gift
link. This review does not claim a new public gift mode works.

## Remaining verification

No actual 711 MB cached install, real LIVE delivery, native/browser acceptance,
public HTTPS end-to-end widget session, or post-Render production catalog fetch
was performed. Archive/package integrity and the full game release gate belong
to parent; Render deployment belongs to the user. The download interception and
small-ZIP fixture are not represented as a full production archive installation.

Production code, credentials and catalogs were not edited. All created evidence,
synthetic installation fixtures and isolated test user data stay under this
compatibility directory. Owned game processes and test sockets were closed.
